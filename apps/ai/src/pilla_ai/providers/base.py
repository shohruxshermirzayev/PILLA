"""Provayder qatlamining umumiy shartnomasi (docs/AI_MULTI_AGENT_ARCHITECTURE.md §2).

Har bir provayder (Claude, OpenAI, Gemini) shu shartnomani bajaradigan adapter orqali ulanadi.
Qolgan kod provayderning o'ziga xos API'sini bilmaydi: faqat shu fayldagi turlar bilan ishlaydi.
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from enum import StrEnum
from typing import Literal, Protocol, runtime_checkable

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ChatMessage(BaseModel):
    model_config = ConfigDict(frozen=True)

    role: Literal["user", "assistant"]
    content: str = Field(min_length=1)


class GenerateRequest(BaseModel):
    """Matn yaratish so'rovi. Provayderga xos sozlamalar bu yerga kirmaydi."""

    model_config = ConfigDict(frozen=True)

    messages: tuple[ChatMessage, ...] = Field(min_length=1)
    system: str | None = None
    # Ko'rsatilmasa provayderning sozlangan modeli ishlatiladi.
    model: str | None = None
    max_output_tokens: int = Field(default=1024, gt=0, le=128_000)

    @model_validator(mode="after")
    def _first_message_is_from_user(self) -> GenerateRequest:
        if self.messages[0].role != "user":
            raise ValueError("birinchi xabar foydalanuvchidan bo'lishi kerak")
        return self


class FinishReason(StrEnum):
    STOP = "stop"
    """Model javobni o'zi tugatdi."""
    LENGTH = "length"
    """Chiqish tokenlari chegarasiga yetdi: javob to'liq emas."""
    REFUSAL = "refusal"
    """Provayder xavfsizlik sababli javob bermadi. Bu xato emas, lekin javob ham emas."""
    OTHER = "other"


class Usage(BaseModel):
    model_config = ConfigDict(frozen=True)

    input_tokens: int = Field(ge=0)
    output_tokens: int = Field(ge=0)


class GenerateResult(BaseModel):
    model_config = ConfigDict(frozen=True)

    provider: str
    # Javobni haqiqatan bergan model (provayder qaytargan nom).
    model: str
    text: str
    finish_reason: FinishReason
    usage: Usage


class TextDelta(BaseModel):
    """Oqimdagi matn bo'lagi."""

    model_config = ConfigDict(frozen=True)

    text: str


class StreamCompleted(BaseModel):
    """Oqim tugadi: yig'ilgan to'liq natija."""

    model_config = ConfigDict(frozen=True)

    result: GenerateResult


StreamEvent = TextDelta | StreamCompleted


class ErrorKind(StrEnum):
    TIMEOUT = "timeout"
    UNAVAILABLE = "unavailable"
    """Tarmoq xatosi yoki provayder tomonidagi nosozlik (5xx)."""
    RATE_LIMITED = "rate_limited"
    AUTH = "auth"
    """Kalit noto'g'ri yoki ruxsat yo'q."""
    INVALID_REQUEST = "invalid_request"
    """So'rovning o'zi noto'g'ri (masalan, model nomi): qayta urinish ham, zaxira ham yordam bermaydi."""
    NOT_CONFIGURED = "not_configured"
    """Provayder uchun kalit yoki model sozlanmagan."""


#: Qayta urinish ma'noga ega bo'lgan xatolar.
RETRYABLE: frozenset[ErrorKind] = frozenset(
    {ErrorKind.TIMEOUT, ErrorKind.UNAVAILABLE, ErrorKind.RATE_LIMITED}
)

#: Zaxira provayderga o'tishga asos bo'ladigan xatolar: provayder ishlamayapti yoki unga yetib bo'lmayapti.
#: Noto'g'ri so'rov bunga kirmaydi; rad javobi (FinishReason.REFUSAL) esa umuman xato emas.
FALLBACK_ELIGIBLE: frozenset[ErrorKind] = RETRYABLE | {ErrorKind.AUTH, ErrorKind.NOT_CONFIGURED}


class ProviderError(Exception):
    """Provayder chaqiruvi muvaffaqiyatsiz tugadi.

    `detail` faqat ichki jurnal uchun: unda provayderning xato matni bo'lishi mumkin, shuning uchun
    foydalanuvchiga ko'rsatilmaydi. Kalit hech qachon bu yerga yozilmaydi.
    """

    def __init__(self, provider: str, kind: ErrorKind, detail: str = "") -> None:
        super().__init__(f"{provider}: {kind.value}")
        self.provider = provider
        self.kind = kind
        self.detail = detail

    @property
    def retryable(self) -> bool:
        return self.kind in RETRYABLE


@runtime_checkable
class Provider(Protocol):
    """Provayder adapteri bajaradigan shartnoma.

    Spetsifikatsiyadagi `embed` va `transcribe` amallari bu bosqichda yo'q: ular bilim bazasi va ovoz
    bosqichlarida (Phase 4) qo'shiladi.
    """

    name: str

    async def generate(self, request: GenerateRequest) -> GenerateResult:
        """Bitta javob. Muvaffaqiyatsizlikda `ProviderError` otadi."""
        ...

    def stream(self, request: GenerateRequest) -> AsyncIterator[StreamEvent]:
        """Matn bo'laklari, oxirida bitta `StreamCompleted`. Muvaffaqiyatsizlikda `ProviderError` otadi."""
        ...
