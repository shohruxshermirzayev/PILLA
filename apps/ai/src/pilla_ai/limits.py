"""Budjet, tezlik chegarasi va taxminiy narx (AI-02).

Hamma hisob foydalanuvchi bo'yicha. Saqlash `UsageStore` interfeysi orqali: hozir xotirada
(`InMemoryUsageStore`, bitta jarayon uchun, qayta ishga tushganda tozalanadi); bazaga yozish keyin DB bilan
shartnoma bo'yicha qo'shiladi va shu interfeysni bajaradi.

Narx halolligi: narxlar kodga yozilmaydi — ularni egasi sozlamada beradi (`AI_PRICE_*`). Narx berilmagan
bo'lsa taxminiy narx `None` va pul budjeti ishlamaydi. Narx faqat taxmin, haqiqiy hisob emas.
"""

from __future__ import annotations

import time
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal
from threading import Lock
from typing import Literal, Protocol

from .providers.base import Usage

_MILLION = Decimal(1_000_000)
WINDOW_SECONDS = 60.0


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


class LimitExceeded(Exception):
    """Chegaradan oshildi: so'rov provayderga yuborilmaydi (pul sarflanmaydi)."""

    def __init__(
        self, kind: Literal["rate_limited", "budget_exceeded"], retry_after: int | None = None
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


class InMemoryUsageStore:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = {}
        self._spent: dict[tuple[str, str], Spent] = {}
        self._reserved: dict[tuple[str, str], Spent] = {}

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


@dataclass(frozen=True)
class Reservation:
    """`check` band qilgan miqdor; `record` (muvaffaqiyat) yoki `release` (xato) bilan yakunlanadi."""

    user_id: str
    day: str
    tokens: int
    cost: Decimal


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

    def _day(self) -> str:
        return datetime.fromtimestamp(self._clock(), UTC).strftime("%Y-%m-%d")

    def check(self, user_id: str, reserve_tokens: int = 0) -> Reservation:
        """Chegaradan oshgan bo'lsa `LimitExceeded`; aks holda `reserve_tokens` ni band qiladi.

        `reserve_tokens` — so'rov ko'pi bilan shuncha token sarflashi mumkin (odatda `max_output_tokens`).
        Tezlik chegarasida so'rov hisobga olinadi va keyin qaytarilmaydi (muvaffaqiyatsiz so'rov ham).
        """
        now = self._clock()
        with self._lock:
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
            self._store.add_reserved(user_id, day, reserve_tokens, hold_cost)
            return Reservation(user_id, day, reserve_tokens, hold_cost)

    def release(self, reservation: Reservation) -> None:
        """Muvaffaqiyatsiz yoki uzilgan so'rov: band qilingan miqdor qaytariladi, sarf yozilmaydi."""
        with self._lock:
            self._store.add_reserved(
                reservation.user_id, reservation.day, -reservation.tokens, -reservation.cost
            )

    def record(self, user_id: str, usage: Usage, reservation: Reservation | None = None) -> Decimal | None:
        """Javob sarfini yozadi (band qilingan miqdor haqiqiyga almashadi); taxminiy narxni qaytaradi."""
        cost = estimate_cost(usage, self._pricing)
        with self._lock:
            if reservation is not None:
                self._store.add_reserved(
                    reservation.user_id, reservation.day, -reservation.tokens, -reservation.cost
                )
            self._store.add_spent(user_id, self._day(), usage.input_tokens + usage.output_tokens, cost)
        return cost
