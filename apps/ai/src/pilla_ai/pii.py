"""Provayderga yuborishdan oldin shaxsiy ma'lumotni almashtirish (R-03, AI-05) — texnik qism.

Standart holatda **o'chiq** (`AI_PII_SCRUB_ENABLED`). Yoqish huquqshunos xulosasi (Q-02) va egasining
qaroridan (B-05) keyin. Bu yordamchi *to'liq anonimlashtirish emas*; aniq chegaralari:
* Topadi: email, telefon (9+ raqamli ketma-ketlik), passport (2 harf + 7 raqam) va so'rovda berilgan ismlar.
* Topmaydi: matndagi ko'rsatilmagan ism, manzil, maktab nomi va hokazo. Ular uchun alohida usul kerak
  (inson yoki model asosida) va hali yo'q.
* Almashtirish `⟦TUR_n⟧` belgisi bilan; provayder belgini o'zgartirsa, javobda qaytarilmaydi.
Almashtirish xaritasi faqat shu so'rov xotirasida turadi: jurnalga yozilmaydi.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from .providers.base import ChatMessage, GenerateRequest

OPEN, CLOSE = "⟦", "⟧"

_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("EMAIL", re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")),
    ("PASSPORT", re.compile(r"\b[A-Z]{2}\s?\d{7}\b")),
    # Telefon va uzun raqamlar: raqamlar orasida bo'sh joy, tire, qavs bo'lishi mumkin; kamida 9 raqam.
    ("PHONE", re.compile(r"\+?\d(?:[\s().-]*\d){8,}")),
)


@dataclass
class Scrubbed:
    """Bitta so'rovning almashtirish xaritasi: belgi → asl qiymat."""

    mapping: dict[str, str] = field(default_factory=dict)
    _counts: dict[str, int] = field(default_factory=dict)
    _by_value: dict[str, str] = field(default_factory=dict)

    def token_for(self, kind: str, value: str) -> str:
        known = self._by_value.get(value)
        if known is not None:
            return known
        self._counts[kind] = self._counts.get(kind, 0) + 1
        token = f"{OPEN}{kind}_{self._counts[kind]}{CLOSE}"
        self.mapping[token] = value
        self._by_value[value] = token
        return token

    def restore(self, text: str) -> str:
        for token, value in self.mapping.items():
            text = text.replace(token, value)
        return text


def scrub_text(text: str, state: Scrubbed, names: tuple[str, ...] = ()) -> str:
    # Ismlar eng uzunidan boshlab (qisqa ism uzunining ichida qolib ketmasin).
    for name in sorted({n.strip() for n in names if n.strip()}, key=len, reverse=True):
        text = re.sub(
            re.escape(name), lambda m: state.token_for("NAME", m.group(0)), text, flags=re.IGNORECASE
        )
    for kind, pattern in _PATTERNS:
        text = pattern.sub(lambda m, k=kind: state.token_for(k, m.group(0)), text)
    return text


def scrub_request(request: GenerateRequest, names: tuple[str, ...] = ()) -> tuple[GenerateRequest, Scrubbed]:
    state = Scrubbed()
    messages = tuple(
        ChatMessage(role=m.role, content=scrub_text(m.content, state, names)) for m in request.messages
    )
    system = None if request.system is None else scrub_text(request.system, state, names)
    return request.model_copy(update={"messages": messages, "system": system}), state


class StreamRestorer:
    """Oqimda belgilarni qaytarish: bo'laklar belgini o'rtasidan bo'lib yuborishi mumkin, shuning uchun
    tugallanmagan belgi boshi ushlab turiladi."""

    def __init__(self, state: Scrubbed) -> None:
        self._state = state
        self._pending = ""

    def feed(self, chunk: str) -> str:
        text = self._pending + chunk
        cut = text.rfind(OPEN)
        if cut != -1 and CLOSE not in text[cut:]:
            self._pending, text = text[cut:], text[:cut]
        else:
            self._pending = ""
        return self._state.restore(text)

    def flush(self) -> str:
        rest, self._pending = self._pending, ""
        return self._state.restore(rest)
