"""Budjet, tezlik chegarasi va taxminiy narx (AI-02).

Hisob foydalanuvchi bo'yicha, ixtiyoriy ravishda butun xizmat bo'yicha ham (`global_*`: Gemini Free kvotasi
loyiha
bo'yicha hisoblanadi). Saqlash `UsageStore` interfeysi orqali:
* `InMemoryUsageStore` — bitta jarayon, qayta ishga tushganda tozalanadi (lokal ishlab chiqish);
* `SqliteUsageStore` (`AI_USAGE_DB_PATH`) — so'rovlar va sarf faylda: qayta ishga tushish kunlik hisobni nolga
  tushirmaydi; bir serverdagi bir nechta jarayon ham bitta faylni bo'lishadi (`BEGIN IMMEDIATE`).

Narx halolligi: narxlar kodga yozilmaydi — ularni egasi sozlamada beradi (`AI_PRICE_*`). Narx berilmagan
bo'lsa taxminiy narx `None` va pul budjeti ishlamaydi. Narx faqat taxmin, haqiqiy hisob emas.
"""

from __future__ import annotations

import sqlite3
import time
from collections import deque
from collections.abc import Callable, Iterator
from contextlib import AbstractContextManager, contextmanager, nullcontext
from contextvars import ContextVar
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from threading import Lock
from typing import Literal, Protocol

from .providers.base import Usage

_MILLION = Decimal(1_000_000)
WINDOW_SECONDS = 60.0
#: Butun xizmat hisoblagichining kaliti (foydalanuvchi id'si UUID: bu qiymat bilan to'qnashmaydi).
GLOBAL_KEY = "*"


class CallCount:
    """Bitta foydalanuvchi so'rovi davomida provayderga ketgan chaqiruvlar (qayta urinishlar ham) soni."""

    def __init__(self) -> None:
        self.value = 0


_current_count: ContextVar[CallCount | None] = ContextVar("pilla_ai_call_count", default=None)


@contextmanager
def counting_calls(count: CallCount) -> Iterator[CallCount]:
    """Shu blokdagi provayder chaqiruvlari `count` ga yoziladi (`CallCounter` gateway jurnali orqali)."""
    token = _current_count.set(count)
    try:
        yield count
    finally:
        _current_count.reset(token)


class CallCounter:
    """Gateway jurnali (`CallLog`): har bir urinishni joriy so'rov hisoblagichiga qo'shadi. Gemini Free kunlik
    kvotasi har bir chaqiruv bo'yicha (muvaffaqiyatsizi ham) hisoblanadi — foydalanuvchi
    savoli bo'yicha emas."""

    def record(self, attempt: object) -> None:
        count = _current_count.get()
        if count is not None:
            count.value += 1


def _nth_sunday(year: int, month: int, n: int) -> datetime:
    first = datetime(year, month, 1, tzinfo=UTC)
    offset = (6 - first.weekday()) % 7
    return first + timedelta(days=offset + 7 * (n - 1))


def pacific_day(now: float) -> tuple[str, float]:
    """Tinch okeani vaqti (America/Los_Angeles) bo'yicha sana va keyingi yarim tungacha soniyalar.

    Gemini API kunlik kvotasi (RPD) shu vaqtda yangilanadi (aistudio.google.com/docs/rate-limits). Tizimdagi
    tzdata'ga
    bog'lanmaslik uchun AQSh qoidasi: yozgi vaqt martning 2-yakshanbasi 02:00 dan noyabrning 1-yakshanbasi
    02:00 gacha.
    """
    moment = datetime.fromtimestamp(now, UTC)
    dst_start = _nth_sunday(moment.year, 3, 2) + timedelta(hours=10)  # 02:00 PST = 10:00 UTC
    dst_end = _nth_sunday(moment.year, 11, 1) + timedelta(hours=9)  # 02:00 PDT = 09:00 UTC
    offset = timedelta(hours=-7) if dst_start <= moment < dst_end else timedelta(hours=-8)
    local = moment + offset
    midnight = datetime(local.year, local.month, local.day, tzinfo=UTC) + timedelta(days=1) - offset
    return local.strftime("%Y-%m-%d"), max((midnight - moment).total_seconds(), 1.0)


@dataclass(frozen=True)
class Pricing:
    """Million token uchun narx (USD). Qiymatlarni egasi beradi."""

    input_per_mtok: Decimal
    output_per_mtok: Decimal


def estimate_cost(usage: Usage, pricing: Pricing | None) -> Decimal | None:
    """Taxminiy narx (USD). Narx berilmagan bo'lsa `None`: o'ylab topilmaydi."""
    if pricing is None:
        return None
    return (
        Decimal(usage.input_tokens) * pricing.input_per_mtok
        + Decimal(usage.output_tokens) * pricing.output_per_mtok
    ) / _MILLION


@dataclass(frozen=True)
class Limits:
    """`None` — shu chegara qo'yilmagan."""

    requests_per_minute: int | None = None
    daily_token_budget: int | None = None
    daily_cost_budget: Decimal | None = None
    # Butun xizmat bo'yicha (hamma foydalanuvchi birga).
    global_requests_per_minute: int | None = None
    global_daily_requests: int | None = None


class LimitExceeded(Exception):
    """Chegaradan oshildi: so'rov provayderga yuborilmaydi (pul sarflanmaydi)."""

    def __init__(
        self,
        kind: Literal["rate_limited", "budget_exceeded", "ai_quota_exhausted"],
        retry_after: int | None = None,
    ) -> None:
        super().__init__(kind)
        self.kind = kind
        # Soniyalarda; tezlik chegarasida qachon qayta urinish mumkinligi.
        self.retry_after = retry_after


@dataclass(frozen=True)
class Spent:
    tokens: int = 0
    cost: Decimal = Decimal(0)


class UsageStore(Protocol):
    """Saqlash interfeysi. Bazaga yozuvchi amalga oshirish ham shuni bajaradi."""

    def hits_in_window(self, user_id: str, now: float, window: float) -> list[float]:
        """Oynadagi so'rov vaqtlari (eskirganlari tashlanadi)."""

    def add_hit(self, user_id: str, now: float) -> None: ...

    def spent_on(self, user_id: str, day: str) -> Spent: ...

    def add_spent(self, user_id: str, day: str, tokens: int, cost: Decimal | None) -> None: ...

    def reserved_on(self, user_id: str, day: str) -> Spent:
        """Hali yakunlanmagan so'rovlar band qilgan miqdor."""

    def add_reserved(self, user_id: str, day: str, tokens: int, cost: Decimal) -> None:
        """Band qilingan miqdorga qo'shadi (manfiy qiymat — qaytaradi)."""

    def requests_on(self, key: str, day: str) -> int:
        """Shu kungi qabul qilingan so'rovlar soni (butun xizmat kunlik kvotasi uchun)."""

    def add_request(self, key: str, day: str, count: int = 1) -> None: ...

    def transaction(self) -> AbstractContextManager[object]:
        """Tekshiruv va yozuv bitta atomar qadamda (jarayonlararo). Xotiradagi omborda — bo'sh."""


class InMemoryUsageStore:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = {}
        self._spent: dict[tuple[str, str], Spent] = {}
        self._reserved: dict[tuple[str, str], Spent] = {}
        self._requests: dict[tuple[str, str], int] = {}

    def transaction(self) -> AbstractContextManager[object]:
        return nullcontext()

    def requests_on(self, key: str, day: str) -> int:
        return self._requests.get((key, day), 0)

    def add_request(self, key: str, day: str, count: int = 1) -> None:
        self._requests[(key, day)] = self.requests_on(key, day) + count

    def hits_in_window(self, user_id: str, now: float, window: float) -> list[float]:
        hits = self._hits.get(user_id)
        if hits is None:
            return []
        while hits and hits[0] <= now - window:
            hits.popleft()
        if not hits:
            del self._hits[user_id]
            return []
        return list(hits)

    def add_hit(self, user_id: str, now: float) -> None:
        self._hits.setdefault(user_id, deque()).append(now)

    def spent_on(self, user_id: str, day: str) -> Spent:
        return self._spent.get((user_id, day), Spent())

    def add_spent(self, user_id: str, day: str, tokens: int, cost: Decimal | None) -> None:
        current = self.spent_on(user_id, day)
        self._spent[(user_id, day)] = Spent(current.tokens + tokens, current.cost + (cost or Decimal(0)))

    def reserved_on(self, user_id: str, day: str) -> Spent:
        return self._reserved.get((user_id, day), Spent())

    def add_reserved(self, user_id: str, day: str, tokens: int, cost: Decimal) -> None:
        current = self.reserved_on(user_id, day)
        self._reserved[(user_id, day)] = Spent(current.tokens + tokens, current.cost + cost)


class SqliteUsageStore(InMemoryUsageStore):
    """So'rovlar oynasi, kunlik sarf va kunlik so'rovlar soni SQLite faylida.

    Band qilingan (hali yakunlanmagan) miqdor jarayon xotirasida qoladi: jarayon to'satdan to'xtasa, osilib
    qolgan
    band qilish kunlik budjetni yemasligi uchun. Ma'lumotlar faqat sonlar va foydalanuvchi id'si: matn yo'q.
    """

    def __init__(self, path: str) -> None:
        super().__init__()
        self._db = sqlite3.connect(path, timeout=10, isolation_level=None, check_same_thread=False)
        self._db.execute("pragma journal_mode=wal")
        self._db.executescript(
            """
            create table if not exists hits (key text not null, at real not null);
            create index if not exists hits_key_at on hits (key, at);
            create table if not exists spent (
              key text not null, day text not null, tokens integer not null, cost text not null,
              primary key (key, day));
            create table if not exists requests (
              key text not null, day text not null, count integer not null, primary key (key, day));
            """
        )
        self._depth = 0

    @contextmanager
    def transaction(self) -> Iterator[object]:
        # Ichma-ich chaqiruvda tashqi tranzaksiya ishlatiladi.
        if self._depth:
            self._depth += 1
            try:
                yield self
            finally:
                self._depth -= 1
            return
        self._db.execute("begin immediate")
        self._depth = 1
        try:
            yield self
        except BaseException:
            self._db.execute("rollback")
            raise
        else:
            self._db.execute("commit")
        finally:
            self._depth = 0

    def hits_in_window(self, user_id: str, now: float, window: float) -> list[float]:
        self._db.execute("delete from hits where at <= ?", (now - window,))
        rows = self._db.execute("select at from hits where key = ? order by at", (user_id,)).fetchall()
        return [row[0] for row in rows]

    def add_hit(self, user_id: str, now: float) -> None:
        self._db.execute("insert into hits (key, at) values (?, ?)", (user_id, now))

    def spent_on(self, user_id: str, day: str) -> Spent:
        row = self._db.execute(
            "select tokens, cost from spent where key = ? and day = ?", (user_id, day)
        ).fetchone()
        return Spent() if row is None else Spent(row[0], Decimal(row[1]))

    def add_spent(self, user_id: str, day: str, tokens: int, cost: Decimal | None) -> None:
        with self.transaction():
            current = self.spent_on(user_id, day)
            self._db.execute(
                "insert or replace into spent (key, day, tokens, cost) values (?, ?, ?, ?)",
                (user_id, day, current.tokens + tokens, str(current.cost + (cost or Decimal(0)))),
            )

    def requests_on(self, key: str, day: str) -> int:
        row = self._db.execute("select count from requests where key = ? and day = ?", (key, day)).fetchone()
        return 0 if row is None else int(row[0])

    def add_request(self, key: str, day: str, count: int = 1) -> None:
        self._db.execute(
            "insert into requests (key, day, count) values (?, ?, ?) "
            "on conflict (key, day) do update set count = count + excluded.count",
            (key, day, count),
        )

    def close(self) -> None:
        self._db.close()


@dataclass(frozen=True)
class Reservation:
    """`check` band qilgan miqdor; `record` (muvaffaqiyat) yoki `release` (xato) bilan yakunlanadi."""

    user_id: str
    day: str
    tokens: int
    cost: Decimal
    # Butun xizmat kunlik kvotasidan band qilingan provayder chaqiruvlari (Tinch okeani kuni bo'yicha).
    global_day: str | None = None
    calls: int = 0


class UsageGuard:
    """Provayderga yuborishdan oldin `check` (miqdorni band qiladi), keyin `record` yoki `release`.

    Band qilish parallel so'rovlar budjetni birgalikda oshirib yubormasligi uchun: tekshiruv sarf **va** hali
    yakunlanmagan so'rovlarning band qilgan miqdori bo'yicha qilinadi.
    """

    def __init__(
        self,
        limits: Limits,
        store: UsageStore | None = None,
        pricing: Pricing | None = None,
        *,
        clock: Callable[[], float] = time.time,
    ) -> None:
        if limits.daily_cost_budget is not None and pricing is None:
            raise ValueError("pul budjeti narxsiz ishlamaydi: narx berilmagan")
        self._limits = limits
        self._store = store or InMemoryUsageStore()
        self._pricing = pricing
        self._clock = clock
        self._lock = Lock()
        # Hali yakunlanmagan so'rovlar band qilgan chaqiruvlar (jarayon xotirasida, kun bo'yicha).
        self._held_calls: dict[str, int] = {}

    def _day(self) -> str:
        return datetime.fromtimestamp(self._clock(), UTC).strftime("%Y-%m-%d")

    def check(self, user_id: str, reserve_tokens: int = 0, calls: int = 1) -> Reservation:
        """Chegaradan oshgan bo'lsa `LimitExceeded`; aks holda `reserve_tokens` ni band qiladi.

        `reserve_tokens` — so'rov ko'pi bilan shuncha token sarflashi mumkin (odatda `max_output_tokens`).
        `calls` — so'rov provayderga ko'pi bilan nechta chaqiruv qiladi (mentor: bir nechta agent); butun
        xizmat kunlik kvotasidan shuncha band qilinadi, yakunda haqiqiy son yoziladi.
        Tezlik chegarasida so'rov hisobga olinadi va keyin qaytarilmaydi (muvaffaqiyatsiz so'rov ham).
        """
        now = self._clock()
        with self._lock, self._store.transaction():
            # Butun xizmat kvotasi birinchi: tugagan bo'lsa foydalanuvchiga aniq «bepul limit tugadi»
            # deyiladi.
            global_day, until_reset = pacific_day(now)
            global_daily = self._limits.global_daily_requests
            if global_daily is not None:
                used = self._store.requests_on(GLOBAL_KEY, global_day) + self._held_calls.get(global_day, 0)
                if used + calls > global_daily:
                    raise LimitExceeded("ai_quota_exhausted", int(until_reset) + 1)
            global_rpm = self._limits.global_requests_per_minute
            if global_rpm is not None:
                hits = self._store.hits_in_window(GLOBAL_KEY, now, WINDOW_SECONDS)
                if len(hits) >= global_rpm:
                    raise LimitExceeded("rate_limited", max(int(hits[0] + WINDOW_SECONDS - now) + 1, 1))
            limit = self._limits.requests_per_minute
            if limit is not None:
                hits = self._store.hits_in_window(user_id, now, WINDOW_SECONDS)
                if len(hits) >= limit:
                    retry = int(hits[0] + WINDOW_SECONDS - now) + 1
                    raise LimitExceeded("rate_limited", max(retry, 1))
            day = self._day()
            spent = self._store.spent_on(user_id, day)
            held = self._store.reserved_on(user_id, day)
            # Band qilingan narx: chiqish tokenlari eng qimmat narxda (kirish hajmi oldindan noma'lum).
            hold_cost = estimate_cost(
                Usage(input_tokens=0, output_tokens=reserve_tokens), self._pricing
            ) or Decimal(0)
            tokens_cap = self._limits.daily_token_budget
            if tokens_cap is not None and spent.tokens + held.tokens + reserve_tokens > tokens_cap:
                raise LimitExceeded("budget_exceeded")
            cost_cap = self._limits.daily_cost_budget
            if cost_cap is not None and spent.cost + held.cost + hold_cost >= cost_cap:
                raise LimitExceeded("budget_exceeded")
            # Hamma tekshiruvdan o'tgandan keyingina so'rov oynaga yoziladi va miqdor band qilinadi.
            self._store.add_hit(user_id, now)
            if global_rpm is not None:
                self._store.add_hit(GLOBAL_KEY, now)
            held_day = None
            if global_daily is not None:
                held_day = global_day
                self._held_calls[global_day] = self._held_calls.get(global_day, 0) + calls
            self._store.add_reserved(user_id, day, reserve_tokens, hold_cost)
            return Reservation(user_id, day, reserve_tokens, hold_cost, held_day, calls if held_day else 0)

    def _settle_calls(self, reservation: Reservation, calls_used: int | None) -> None:
        """Band qilingan chaqiruvlar o'rniga haqiqatan ketganlari kunlik hisobga yoziladi (noma'lum bo'lsa —
        band qilingani: ehtiyot tomoni)."""
        if reservation.global_day is None:
            return
        day = reservation.global_day
        self._held_calls[day] = max(self._held_calls.get(day, 0) - reservation.calls, 0)
        if not self._held_calls[day]:
            del self._held_calls[day]
        used = reservation.calls if not calls_used else calls_used
        self._store.add_request(GLOBAL_KEY, day, used)

    def release(self, reservation: Reservation, calls_used: int | None = None) -> None:
        """Muvaffaqiyatsiz yoki uzilgan so'rov: band qilingan miqdor qaytariladi, token sarfi yozilmaydi.
        Provayderga ketgan chaqiruvlar esa kunlik kvotaga yoziladi (Google ularni ham hisoblaydi)."""
        with self._lock, self._store.transaction():
            self._store.add_reserved(
                reservation.user_id, reservation.day, -reservation.tokens, -reservation.cost
            )
            self._settle_calls(reservation, calls_used)

    def record(
        self,
        user_id: str,
        usage: Usage,
        reservation: Reservation | None = None,
        calls_used: int | None = None,
    ) -> Decimal | None:
        """Javob sarfini yozadi (band qilingan miqdor haqiqiyga almashadi); taxminiy narxni qaytaradi."""
        cost = estimate_cost(usage, self._pricing)
        with self._lock, self._store.transaction():
            if reservation is not None:
                self._store.add_reserved(
                    reservation.user_id, reservation.day, -reservation.tokens, -reservation.cost
                )
                self._settle_calls(reservation, calls_used)
            self._store.add_spent(user_id, self._day(), usage.input_tokens + usage.output_tokens, cost)
        return cost
