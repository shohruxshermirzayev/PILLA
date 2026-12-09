"""Chek matnini qoidalar bilan tahlil qilish (tashqi model yo'q).

Natija — faqat dastlabki ma'lumot va belgilar.

Ajratiladi: summa, sana/vaqt, tranzaksiya raqami, qabul qiluvchi karta oxirgi 4 raqami, muvaffaqiyat holati.
Belgilar bazadagi ro'yxat bilan bir xil (supabase/migrations/20261213100000_card_payments.sql):
`amount_mismatch`, `amount_missing`, `unreadable`, `no_success_status`, `txn_missing`, `date_before_order`,
`date_missing`, `date_in_future`, `recipient_mismatch`, `recipient_unverified`.

Maxfiylik: natijaga OCR matni, to'liq karta raqami, telefon va jo'natuvchi ma'lumoti kirmaydi —
faqat yuqoridagi maydonlar. Xulosa (`summary`) shu maydonlardan yasaladi, chek matnidan nusxa olinmaydi.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta, timezone

ENGINE = "ocr-rules-v1"
TASHKENT = timezone(timedelta(hours=5))
#: Soat farqi uchun yo'l qo'yiladigan oraliq (chek buyurtmadan biroz oldin yoki "kelajakda" ko'rinsa).
CLOCK_TOLERANCE = timedelta(minutes=15)
#: Shu belgilar shubhali hisoblanmaydi (Admin baribir bankda tekshiradi).
SOFT_FLAGS = frozenset({"recipient_unverified"})
MIN_MEANINGFUL_CHARS = 15

# Har xil apostroflar (U+02BB, U+2019, U+2018, U+02BC) va bo'sh joylar (NBSP, tor bo'sh joy) oddiy belgiga.
_APOSTROPHES = str.maketrans(
    {
        "\u02bb": "'",
        "\u2019": "'",
        "\u2018": "'",
        "`": "'",
        "\u02bc": "'",
        "\u00a0": " ",
        "\u202f": " ",
        "\u2009": " ",
    }
)

_CURRENCY = r"(?:so'?m|сум|сўм|uzs|sum)\b"
_NUMBER = r"(\d{1,3}(?:[ .,]\d{3})+|\d+)(?:[.,](\d{1,2}))?"
_AMOUNT_WITH_CURRENCY = re.compile(_NUMBER + r"\s*" + _CURRENCY, re.IGNORECASE)
_AMOUNT_AFTER_KEYWORD = re.compile(
    r"(?:summa|сумма|amount|jami|итого|miqdor|total)\w*\s*[:\-]?\s*" + _NUMBER, re.IGNORECASE
)
_FEE_LINE = re.compile(
    r"komissiya|комисси|commission|fee\b|cashback|keshbek|balans|баланс|qoldiq|остаток", re.IGNORECASE
)

_NEGATIVE = re.compile(
    r"muvaffaqiyatsiz|rad etil|bekor qilin|xatolik|отклон|ошибк|неуспеш|не выполн"
    r"|failed|declined|rejected|error|cancel",
    re.IGNORECASE,
)
_POSITIVE = re.compile(
    r"muvaffaqiyatli|bajarildi|o'tkazildi|amalga oshirildi|to'landi|успешн|выполнен|исполнен|проведен|оплачен"
    r"|success|completed|approved|\bpaid\b",
    re.IGNORECASE,
)

# Avval aniq kalit so'zlar (tranzaksiya, kvitansiya, RRN, chek raqami), keyin umumiylari (operatsiya, to'lov).
_TXN_KEYWORDS = (
    re.compile(
        r"(?:tranzaksiya|transaksiya|транзакци|transaction|txn|kvitansiya|квитанц|\brrn\b|chek|чек|receipt)\w*",
        re.IGNORECASE,
    ),
    re.compile(r"(?:operatsiya|операци|платеж|to'lov|payment)\w*", re.IGNORECASE),
)
_TIME = re.compile(r"\d{1,2}:\d{2}(?::\d{2})?")
_TXN_TOKEN = re.compile(r"(?<![A-Za-z0-9])[A-Za-z0-9][A-Za-z0-9_.\-]{4,63}")

_DATE_DMY = re.compile(r"(?<!\d)(\d{2})[./](\d{2})[./](\d{4})(?:[ ,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?")
_DATE_YMD = re.compile(r"(?<!\d)(\d{4})-(\d{2})-(\d{2})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?")

_MASKED_CARD = re.compile(r"[*xX•]{2,}[\s*xX•]*(\d{4})(?!\d)")
_FULL_CARD = re.compile(r"(?<!\d)\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?(\d{4})(?!\d)")
_RECIPIENT_LINE = re.compile(
    r"qabul qiluvchi|oluvchi|получател|recipient|kimga|кому|payee|beneficiary", re.IGNORECASE
)


@dataclass(frozen=True)
class ReceiptCheck:
    verdict: str
    amount_uzs: int | None = None
    paid_at: datetime | None = None
    txn_id: str | None = None
    recipient_last4: str | None = None
    success: bool | None = None
    flags: list[str] = field(default_factory=list)
    summary: str = ""
    engine: str = ENGINE

    def as_dict(self) -> dict:
        return {
            "verdict": self.verdict,
            "amount_uzs": self.amount_uzs,
            "paid_at": self.paid_at.astimezone(UTC).isoformat().replace("+00:00", "Z")
            if self.paid_at
            else None,
            "txn_id": self.txn_id,
            "recipient_last4": self.recipient_last4,
            "success": self.success,
            "flags": list(self.flags),
            "summary": self.summary,
            "engine": self.engine,
        }


def _normalize(text: str) -> str:
    return text.translate(_APOSTROPHES)


def _to_int(whole: str) -> int | None:
    digits = re.sub(r"[ .,]", "", whole)
    if not digits.isdigit() or len(digits) > 10:
        return None
    return int(digits)


def _amounts(lines: list[str]) -> tuple[list[int], list[int]]:
    """(kalit so'z yonidagilar, valyuta bilan yozilganlar). Komissiya/balans qatorlari hisobga olinmaydi."""
    keyword: list[int] = []
    currency: list[int] = []
    for line in lines:
        if _FEE_LINE.search(line):
            continue
        for match in _AMOUNT_AFTER_KEYWORD.finditer(line):
            value = _to_int(match.group(1))
            if value:
                keyword.append(value)
        for match in _AMOUNT_WITH_CURRENCY.finditer(line):
            value = _to_int(match.group(1))
            if value:
                currency.append(value)
    return keyword, currency


def _success(text: str) -> bool | None:
    if _NEGATIVE.search(text):
        return False
    if _POSITIVE.search(text):
        return True
    return None


def _is_date_or_time(value: str) -> bool:
    return bool(_DATE_DMY.fullmatch(value) or _DATE_YMD.fullmatch(value) or _TIME.fullmatch(value))


def _txn(lines: list[str]) -> str | None:
    for keywords in _TXN_KEYWORDS:
        for line in lines:
            for keyword in keywords.finditer(line):
                rest = line[keyword.end() :]
                for token in _TXN_TOKEN.finditer(rest):
                    value = token.group(0).rstrip(".-_")
                    # Raqamsiz so'z (masalan, "raqami"), sana yoki vaqt tranzaksiya emas.
                    if len(value) >= 5 and any(ch.isdigit() for ch in value) and not _is_date_or_time(value):
                        return value
    return None


def _datetime(text: str) -> tuple[datetime | None, bool]:
    """(vaqt, faqat sana). Chekdagi vaqt Toshkent vaqti deb olinadi."""
    for pattern, order in ((_DATE_DMY, "dmy"), (_DATE_YMD, "ymd")):
        for match in pattern.finditer(text):
            a, b, c, hh, mm, ss = match.groups()
            day, month, year = (int(a), int(b), int(c)) if order == "dmy" else (int(c), int(b), int(a))
            try:
                value = datetime(year, month, day, int(hh or 0), int(mm or 0), int(ss or 0), tzinfo=TASHKENT)
            except ValueError:
                continue
            return value, hh is None
    return None, False


def _cards(lines: list[str]) -> tuple[list[str], list[str]]:
    """(qabul qiluvchi qatoridagi oxirgi 4 raqamlar, hamma kartalarning oxirgi 4 raqami)."""
    recipient: list[str] = []
    every: list[str] = []
    for line in lines:
        found = [m.group(1) for m in _MASKED_CARD.finditer(line)] + [
            m.group(1) for m in _FULL_CARD.finditer(line)
        ]
        every.extend(found)
        if _RECIPIENT_LINE.search(line):
            recipient.extend(found)
    return recipient, every


def _uzs(value: int) -> str:
    return f"{value:,}".replace(",", " ")


def analyze_text(
    text: str | None,
    *,
    expected_amount: int,
    card_last4: str | None,
    order_created_at: datetime,
    now: datetime,
) -> ReceiptCheck:
    raw = _normalize(text or "")
    if sum(ch.isalnum() for ch in raw) < MIN_MEANINGFUL_CHARS:
        return ReceiptCheck(
            verdict="unreadable",
            flags=["unreadable"],
            summary="Chek o'qilmadi (rasm sifati past yoki matn yo'q). Administrator qo'lda tekshiradi.",
        )
    lines = [line.strip() for line in raw.splitlines() if line.strip()]
    flags: list[str] = []

    keyword_amounts, currency_amounts = _amounts(lines)
    candidates = keyword_amounts + currency_amounts
    if expected_amount in candidates:
        amount: int | None = expected_amount
    elif candidates:
        amount = (keyword_amounts or currency_amounts)[0]
        flags.append("amount_mismatch")
    else:
        amount = None
        flags.append("amount_missing")

    success = _success(raw)
    if success is not True:
        flags.append("no_success_status")

    txn = _txn(lines)
    if txn is None:
        flags.append("txn_missing")

    paid_at, date_only = _datetime(raw)
    if paid_at is None:
        flags.append("date_missing")
    elif date_only:
        if paid_at.date() < order_created_at.astimezone(TASHKENT).date():
            flags.append("date_before_order")
        elif paid_at.date() > now.astimezone(TASHKENT).date():
            flags.append("date_in_future")
    elif paid_at < order_created_at - CLOCK_TOLERANCE:
        flags.append("date_before_order")
    elif paid_at > now + CLOCK_TOLERANCE:
        flags.append("date_in_future")

    recipient_last4: str | None = None
    if card_last4:
        recipient, every = _cards(lines)
        if recipient:
            recipient_last4 = card_last4 if card_last4 in recipient else recipient[0]
            if card_last4 not in recipient:
                flags.append("recipient_mismatch")
        elif card_last4 in every:
            recipient_last4 = card_last4
        else:
            flags.append("recipient_unverified")

    hard = [flag for flag in flags if flag not in SOFT_FLAGS]
    verdict = "suspicious" if hard else "ok"
    return ReceiptCheck(
        verdict=verdict,
        amount_uzs=amount,
        paid_at=paid_at,
        txn_id=txn,
        recipient_last4=recipient_last4,
        success=success,
        flags=flags,
        summary=_summary(
            amount, expected_amount, success, txn, paid_at, date_only, card_last4, recipient_last4, flags
        ),
    )


def _summary(
    amount: int | None,
    expected: int,
    success: bool | None,
    txn: str | None,
    paid_at: datetime | None,
    date_only: bool,
    card_last4: str | None,
    recipient_last4: str | None,
    flags: list[str],
) -> str:
    parts = [
        f"Summa: {_uzs(amount)} so'm (kutilgan: {_uzs(expected)} so'm)."
        if amount is not None
        else f"Summa topilmadi (kutilgan: {_uzs(expected)} so'm).",
        {True: "Holat: muvaffaqiyatli.", False: "Holat: muvaffaqiyatsiz yoki rad etilgan."}.get(
            success, "Muvaffaqiyat holati topilmadi."
        ),
        f"Tranzaksiya: {txn}." if txn else "Tranzaksiya raqami topilmadi.",
    ]
    if paid_at is None:
        parts.append("Sana topilmadi.")
    else:
        parts.append(f"Sana: {paid_at.strftime('%d.%m.%Y' if date_only else '%d.%m.%Y %H:%M')} (Toshkent).")
    if card_last4:
        if recipient_last4 == card_last4:
            parts.append(f"Qabul qiluvchi karta: ****{card_last4} (mos).")
        elif recipient_last4:
            parts.append(f"Qabul qiluvchi karta: ****{recipient_last4} — kutilgan ****{card_last4} emas.")
        else:
            parts.append("Qabul qiluvchi karta chekda aniqlanmadi.")
    if "date_before_order" in flags:
        parts.append("Chek sanasi buyurtmadan oldin — eski chek bo'lishi mumkin.")
    if "date_in_future" in flags:
        parts.append("Chek sanasi kelajakda.")
    return " ".join(parts)[:500]
