"""Mentor so'rovi shakli: savol, daraja, ixtiyoriy ilovalar va manbalar.

Noma'lum maydon (model, baho, `official` va h.k.) rad etiladi — xuddi `/ai/generate` dagidek.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from ..sources import MAX_SOURCES, Source

MAX_QUESTION_CHARS = 8_000
MAX_ATTACHMENTS = 5
MAX_ATTACHMENT_CHARS = 20_000
MAX_OUTPUT_TOKENS = 4096

Level = Literal["beginner", "intermediate", "advanced"]


class Attachment(BaseModel):
    """Ilova. `text` — foydalanuvchi matni; `document` — hujjatdan (PDF, DOCX) Next.js tomonida ajratib
    olingan matn. `image` — rasm: hozir modelga yuborilmaydi (`unsupported_attachment`), tahlil qilingan deb
    ko'rsatilmaydi."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    kind: Literal["text", "document", "image"]
    name: str = Field(min_length=1, max_length=200)
    text: str | None = Field(default=None, max_length=MAX_ATTACHMENT_CHARS)
    # Rasm uchun (base64). Qabul qilinadi, lekin provayderga yuborilmaydi va saqlanmaydi.
    media_type: str | None = Field(default=None, max_length=100)
    data: str | None = None

    @model_validator(mode="after")
    def _text_kinds_have_text(self) -> Attachment:
        if self.kind in ("text", "document") and not (self.text and self.text.strip()):
            raise ValueError("matnli ilovada matn bo'lishi kerak")
        return self


class MentorBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=1, max_length=MAX_QUESTION_CHARS)
    # Foydalanuvchi darajasi: ko'rsatmalar shunga moslashadi.
    level: Level = "intermediate"
    attachments: list[Attachment] = Field(default_factory=list, max_length=MAX_ATTACHMENTS)
    sources: list[Source] = Field(default_factory=list, max_length=MAX_SOURCES)
    # Mutaxassis agent javobining chegarasi (har bir qadam uchun).
    max_output_tokens: int = Field(default=1024, gt=0, le=MAX_OUTPUT_TOKENS)
    # Almashtiriladigan ismlar (faqat shaxsiy ma'lumotni olib tashlash yoqilgan bo'lsa).
    known_names: list[str] = Field(default_factory=list, max_length=20)

    @model_validator(mode="after")
    def _question_not_blank(self) -> MentorBody:
        if not self.question.strip():
            raise ValueError("savol bo'sh")
        return self

    @model_validator(mode="after")
    def _source_ids_are_unique(self) -> MentorBody:
        ids = [source.id for source in self.sources]
        if len(ids) != len(set(ids)):
            raise ValueError("manba id'lari takrorlanmasligi kerak")
        return self
