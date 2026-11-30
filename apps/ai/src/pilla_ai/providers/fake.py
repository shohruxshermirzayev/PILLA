"""Soxta provayder: testlar va kalitsiz lokal ishlab chiqish uchun.

Haqiqiy model chaqirilmaydi. Javoblar oldindan berilgan ssenariydan olinadi, shuning uchun testlar
provayderning har qanday holatini (javob, kechikish, xato) aniq takrorlay oladi. Ishchi muhitda
ishlatilmaydi: `registry.py` uni faqat `AI_ALLOW_FAKE_PROVIDER=true` bo'lganda ro'yxatga qo'shadi.
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator, Sequence
from dataclasses import dataclass, field

from .base import (
    ErrorKind,
    FinishReason,
    GenerateRequest,
    GenerateResult,
    ProviderError,
    StreamCompleted,
    StreamEvent,
    TextDelta,
    Usage,
)


@dataclass(frozen=True)
class Reply:
    """Bitta chaqiruvga javob: matn, yoki `error` berilsa — xato."""

    text: str = "soxta javob"
    finish_reason: FinishReason = FinishReason.STOP
    error: ErrorKind | None = None
    # Javobdan oldingi kutish (soniya): vaqt chegarasi testlari uchun.
    delay: float = 0.0
    # Oqimda shuncha bo'lakdan keyin xato: oqim o'rtasidagi uzilish testlari uchun.
    fail_after_chunks: int | None = None


@dataclass
class FakeProvider:
    name: str = "fake"
    default_model: str = "fake-model"
    # Chaqiruvlar shu ro'yxatdan navbat bilan javob oladi; oxirgisi keyingi barcha chaqiruvlarga takrorlanadi.
    replies: Sequence[Reply] = field(default_factory=lambda: [Reply()])
    calls: list[GenerateRequest] = field(default_factory=list)

    def _next(self, request: GenerateRequest) -> Reply:
        self.calls.append(request)
        return self.replies[min(len(self.calls) - 1, len(self.replies) - 1)]

    def _result(self, request: GenerateRequest, reply: Reply) -> GenerateResult:
        return GenerateResult(
            provider=self.name,
            model=request.model or self.default_model,
            text=reply.text,
            finish_reason=reply.finish_reason,
            usage=Usage(
                input_tokens=sum(len(message.content.split()) for message in request.messages),
                output_tokens=len(reply.text.split()),
            ),
        )

    async def generate(self, request: GenerateRequest) -> GenerateResult:
        reply = self._next(request)
        if reply.delay:
            await asyncio.sleep(reply.delay)
        if reply.error is not None:
            raise ProviderError(self.name, reply.error, "soxta xato")
        return self._result(request, reply)

    async def stream(self, request: GenerateRequest) -> AsyncIterator[StreamEvent]:
        reply = self._next(request)
        if reply.delay:
            await asyncio.sleep(reply.delay)
        if reply.error is not None and reply.fail_after_chunks is None:
            raise ProviderError(self.name, reply.error, "soxta xato")
        words = reply.text.split(" ")
        for index, word in enumerate(words):
            if reply.fail_after_chunks is not None and index >= reply.fail_after_chunks:
                raise ProviderError(self.name, reply.error or ErrorKind.UNAVAILABLE, "oqim o'rtasida uzildi")
            yield TextDelta(text=word if index == 0 else f" {word}")
        yield StreamCompleted(result=self._result(request, reply))
