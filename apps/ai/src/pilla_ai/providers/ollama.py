"""Ollama adapteri (lokal model, native `POST /api/chat`).

Ollama — kompyuterning o'zida ishlaydigan bepul model serveri: kalit yo'q, pul sarflanmaydi, ma'lumot
tashqariga chiqmaydi. Lokal ishlab chiqish va mentorni haqiqiy model bilan sinash uchun (to'lovli provayder
egasining qarorisiz yoqilmaydi).

So'rov va javob shakli 2026-12-05 da rasmiy hujjatdan (github.com/ollama/ollama, docs/api.md,
docs/capabilities/thinking.mdx, docs/api/errors.mdx) tekshirildi va lokal Ollama 0.40.19 bilan jonli
sinaldi:
* So'rov: `model`, `messages` (`system` roli bilan), `stream`, `think`, `options.num_predict`.
* Javob (`stream: false`): `model`, `message.content`, `done`, `done_reason` (`stop`, `length`, ...),
  `prompt_eval_count` (kirish tokenlari), `eval_count` (chiqish tokenlari). `message.thinking` (fikrlash
  izi) javob matniga qo'shilmaydi.
* Oqim (`stream: true`): NDJSON — har qator alohida JSON obyekt, oxirgisida `done: true` va hisoblagichlar.
  Oqim o'rtasidagi xato `{"error": "..."}` qatori bilan keladi (status o'zgarmaydi).
* Xato: HTTP status + `{"error": "..."}`; model topilmasa 404 — bu sozlama xatosi (`not_configured`).

`think`: `False` (standart) — fikrlaydigan modellardan (masalan qwen3.5) toza javob olish uchun fikrlash
o'chiriladi; `True` — yoqiladi; `None` — maydon yuborilmaydi (model standarti).
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from typing import Any

import httpx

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
from .http_json import post_json, post_ndjson

DEFAULT_BASE_URL = "http://127.0.0.1:11434"

_FINISH_REASONS = {
    "stop": FinishReason.STOP,
    "length": FinishReason.LENGTH,
}


def _not_found_is_config_error(error: ProviderError) -> ProviderError:
    """Ollama'da 404 — model yuklab olinmagan yoki nomi xato: so'rov emas, sozlama muammosi."""
    if error.detail == "HTTP 404":
        return ProviderError(error.provider, ErrorKind.NOT_CONFIGURED, "model topilmadi (HTTP 404)")
    return error


def _usage(data: dict[str, Any]) -> Usage:
    return Usage(
        input_tokens=int(data.get("prompt_eval_count") or 0),
        output_tokens=int(data.get("eval_count") or 0),
    )


class OllamaProvider:
    name = "ollama"

    def __init__(
        self,
        *,
        model: str,
        base_url: str = DEFAULT_BASE_URL,
        timeout: float = 60.0,
        think: bool | None = False,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._model = model
        self._think = think
        self._url = f"{base_url.rstrip('/')}/api/chat"
        self._client = httpx.AsyncClient(timeout=timeout, transport=transport)

    def _body(self, request: GenerateRequest, *, stream: bool) -> dict[str, Any]:
        messages = [{"role": message.role, "content": message.content} for message in request.messages]
        if request.system:
            messages.insert(0, {"role": "system", "content": request.system})
        body: dict[str, Any] = {
            "model": request.model or self._model,
            "messages": messages,
            "stream": stream,
            "options": {"num_predict": request.max_output_tokens},
        }
        if self._think is not None:
            body["think"] = self._think
        return body

    def _result(self, data: dict[str, Any], request: GenerateRequest, text: str) -> GenerateResult:
        return GenerateResult(
            provider=self.name,
            model=data.get("model") or request.model or self._model,
            text=text,
            finish_reason=_FINISH_REASONS.get(data.get("done_reason") or "", FinishReason.OTHER),
            usage=_usage(data),
        )

    async def generate(self, request: GenerateRequest) -> GenerateResult:
        try:
            data = await post_json(
                self.name, self._client, self._url, headers={}, body=self._body(request, stream=False)
            )
        except ProviderError as error:
            raise _not_found_is_config_error(error) from error
        if data.get("error"):
            raise ProviderError(self.name, ErrorKind.UNAVAILABLE, "javobda xato")
        text = (data.get("message") or {}).get("content") or ""
        return self._result(data, request, text)

    async def stream(self, request: GenerateRequest) -> AsyncIterator[StreamEvent]:
        parts: list[str] = []
        last: dict[str, Any] | None = None
        try:
            async for chunk in post_ndjson(
                self.name, self._client, self._url, headers={}, body=self._body(request, stream=True)
            ):
                text = (chunk.get("message") or {}).get("content")
                if text:
                    parts.append(text)
                    yield TextDelta(text=text)
                if chunk.get("done"):
                    last = chunk  # oxirgi qator: hisoblagichlar va tugash sababi
        except ProviderError as error:
            raise _not_found_is_config_error(error) from error
        if last is None:
            raise ProviderError(self.name, ErrorKind.UNAVAILABLE, "oqim `done` siz tugadi")
        yield StreamCompleted(result=self._result(last, request, "".join(parts)))
