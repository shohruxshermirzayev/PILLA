"""Gemini adapteri (generateContent, REST).

Holat: qobiq. Jonli API bilan tekshirilmagan (kalit yo'q, Q-04). So'rov va javob maydonlari 2026-11-30 da
rasmiy ma'lumotnomadan tekshirilgan: `POST /v1beta/models/{model}:generateContent`, `systemInstruction`,
`generationConfig.maxOutputTokens`, `candidates[].finishReason`, `usageMetadata`. Server manzili,
`x-goog-api-key` sarlavhasi va oqim uchun `alt=sse` parametri shu sahifada ko'rinmadi: ular oldingi
bilimga asoslangan va jonli sinovda tasdiqlanishi kerak.

Model nomi sozlamadan olinadi (`AI_GEMINI_MODEL`): standart qiymat yo'q.
"""

from __future__ import annotations

from collections.abc import AsyncIterator

import httpx

from .base import (
    FinishReason,
    GenerateRequest,
    GenerateResult,
    StreamCompleted,
    StreamEvent,
    TextDelta,
    Usage,
)
from .http_json import post_json, post_sse

DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com"

_FINISH_REASONS = {
    "STOP": FinishReason.STOP,
    "MAX_TOKENS": FinishReason.LENGTH,
    "SAFETY": FinishReason.REFUSAL,
    "RECITATION": FinishReason.REFUSAL,
    "BLOCKLIST": FinishReason.REFUSAL,
    "PROHIBITED_CONTENT": FinishReason.REFUSAL,
    "SPII": FinishReason.REFUSAL,
}


def _text(candidate: dict) -> str:
    parts = (candidate.get("content") or {}).get("parts") or []
    return "".join(part.get("text", "") for part in parts)


def _usage(data: dict) -> Usage:
    metadata = data.get("usageMetadata") or {}
    return Usage(
        input_tokens=metadata.get("promptTokenCount", 0),
        # Fikrlash tokenlari ham chiqish sifatida hisoblanadi (to'lov shular bo'yicha).
        output_tokens=metadata.get("candidatesTokenCount", 0) + metadata.get("thoughtsTokenCount", 0),
    )


class GeminiProvider:
    name = "gemini"

    def __init__(
        self,
        api_key: str,
        *,
        model: str,
        timeout: float = 60.0,
        base_url: str = DEFAULT_BASE_URL,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._model = model
        self._headers = {"x-goog-api-key": api_key}
        self._base_url = base_url.rstrip("/")
        self._client = httpx.AsyncClient(timeout=timeout, transport=transport)

    def _url(self, request: GenerateRequest, method: str) -> str:
        return f"{self._base_url}/v1beta/models/{request.model or self._model}:{method}"

    def _body(self, request: GenerateRequest) -> dict:
        body: dict = {
            "contents": [
                {"role": "user" if message.role == "user" else "model", "parts": [{"text": message.content}]}
                for message in request.messages
            ],
            "generationConfig": {"maxOutputTokens": request.max_output_tokens},
        }
        if request.system:
            body["systemInstruction"] = {"parts": [{"text": request.system}]}
        return body

    async def generate(self, request: GenerateRequest) -> GenerateResult:
        data = await post_json(
            self.name,
            self._client,
            self._url(request, "generateContent"),
            headers=self._headers,
            body=self._body(request),
        )
        candidate = (data.get("candidates") or [{}])[0]
        return GenerateResult(
            provider=self.name,
            model=data.get("modelVersion") or request.model or self._model,
            text=_text(candidate),
            finish_reason=_FINISH_REASONS.get(candidate.get("finishReason") or "", FinishReason.OTHER),
            usage=_usage(data),
        )

    async def stream(self, request: GenerateRequest) -> AsyncIterator[StreamEvent]:
        parts: list[str] = []
        finish = FinishReason.OTHER
        model = request.model or self._model
        usage = Usage(input_tokens=0, output_tokens=0)
        url = f"{self._url(request, 'streamGenerateContent')}?alt=sse"
        async for chunk in post_sse(
            self.name, self._client, url, headers=self._headers, body=self._body(request)
        ):
            model = chunk.get("modelVersion") or model
            if chunk.get("usageMetadata"):
                usage = _usage(chunk)
            for candidate in chunk.get("candidates") or []:
                text = _text(candidate)
                if text:
                    parts.append(text)
                    yield TextDelta(text=text)
                if candidate.get("finishReason"):
                    finish = _FINISH_REASONS.get(candidate["finishReason"], FinishReason.OTHER)
        yield StreamCompleted(
            result=GenerateResult(
                provider=self.name, model=model, text="".join(parts), finish_reason=finish, usage=usage
            )
        )
