"""OpenAI adapteri (Chat Completions, REST).

Holat: qobiq. Jonli API bilan tekshirilmagan (kalit yo'q, Q-04). So'rov va javob shakli 2026-11-30 da
rasmiy ma'lumotnomadan tekshirilgan: `POST /v1/chat/completions`, `max_completion_tokens`,
`stream_options.include_usage`. Ma'lumotnoma yangi loyihalar uchun Responses API'ni tavsiya qiladi;
qaysi biridan foydalanish Phase 4 da, jonli sinov bilan birga hal qilinadi.

Model nomi sozlamadan olinadi (`AI_OPENAI_MODEL`): standart qiymat yo'q.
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

DEFAULT_BASE_URL = "https://api.openai.com"

_FINISH_REASONS = {
    "stop": FinishReason.STOP,
    "length": FinishReason.LENGTH,
    "content_filter": FinishReason.REFUSAL,
}


class OpenAIProvider:
    name = "openai"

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
        self._headers = {"Authorization": f"Bearer {api_key}"}
        self._url = f"{base_url.rstrip('/')}/v1/chat/completions"
        self._client = httpx.AsyncClient(timeout=timeout, transport=transport)

    def _body(self, request: GenerateRequest) -> dict:
        messages = [{"role": message.role, "content": message.content} for message in request.messages]
        if request.system:
            messages.insert(0, {"role": "system", "content": request.system})
        return {
            "model": request.model or self._model,
            "messages": messages,
            "max_completion_tokens": request.max_output_tokens,
        }

    async def generate(self, request: GenerateRequest) -> GenerateResult:
        data = await post_json(
            self.name, self._client, self._url, headers=self._headers, body=self._body(request)
        )
        choice = (data.get("choices") or [{}])[0]
        usage = data.get("usage") or {}
        return GenerateResult(
            provider=self.name,
            model=data.get("model") or request.model or self._model,
            text=(choice.get("message") or {}).get("content") or "",
            finish_reason=_FINISH_REASONS.get(choice.get("finish_reason") or "", FinishReason.OTHER),
            usage=Usage(
                input_tokens=usage.get("prompt_tokens", 0), output_tokens=usage.get("completion_tokens", 0)
            ),
        )

    async def stream(self, request: GenerateRequest) -> AsyncIterator[StreamEvent]:
        body = {**self._body(request), "stream": True, "stream_options": {"include_usage": True}}
        parts: list[str] = []
        finish = FinishReason.OTHER
        model = request.model or self._model
        usage = Usage(input_tokens=0, output_tokens=0)
        async for chunk in post_sse(self.name, self._client, self._url, headers=self._headers, body=body):
            model = chunk.get("model") or model
            if chunk.get("usage"):
                usage = Usage(
                    input_tokens=chunk["usage"].get("prompt_tokens", 0),
                    output_tokens=chunk["usage"].get("completion_tokens", 0),
                )
            for choice in chunk.get("choices") or []:
                text = (choice.get("delta") or {}).get("content")
                if text:
                    parts.append(text)
                    yield TextDelta(text=text)
                if choice.get("finish_reason"):
                    finish = _FINISH_REASONS.get(choice["finish_reason"], FinishReason.OTHER)
        yield StreamCompleted(
            result=GenerateResult(
                provider=self.name, model=model, text="".join(parts), finish_reason=finish, usage=usage
            )
        )
