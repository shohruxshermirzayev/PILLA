"""Claude adapteri (Anthropic rasmiy SDK'si orqali).

Holat: qobiq. Jonli API bilan tekshirilmagan (kalit yo'q, Q-04); testlar SDK'ni Messages API shaklida
javob beradigan lokal soxta serverga yo'naltiradi.

Eslatmalar:
* Qayta urinishni SDK emas, `gateway.py` boshqaradi (`max_retries=0`): urinishlar soni bitta joyda cheklanadi.
* Joriy modellarda `temperature` kabi tanlash parametrlari yo'q; fikrlash (thinking) doim yoqiq.
  Shu sababli umumiy shartnomada ham bunday sozlamalar yo'q.
* Provayder xavfsizlik sababli javob bermasa (`stop_reason == "refusal"`), bu `FinishReason.REFUSAL`
  sifatida qaytadi. Anthropic'ning server tomonida boshqa modelga o'tkazish imkoniyati (fallbacks)
  ataylab yoqilmagan: loyiha qoidasiga ko'ra boshqa model javobi yashirincha berilmaydi
  (docs/AI_MULTI_AGENT_ARCHITECTURE.md §2, "Halollik").
"""

from __future__ import annotations

from collections.abc import AsyncIterator

import anthropic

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

#: Standart model. Admin boshqa modelni sozlamada belgilaydi (`AI_CLAUDE_MODEL`).
DEFAULT_MODEL = "claude-opus-5-5"

_FINISH_REASONS = {
    "end_turn": FinishReason.STOP,
    "stop_sequence": FinishReason.STOP,
    "max_tokens": FinishReason.LENGTH,
    "model_context_window_exceeded": FinishReason.LENGTH,
    "refusal": FinishReason.REFUSAL,
}


class ClaudeProvider:
    name = "claude"

    def __init__(
        self,
        api_key: str,
        *,
        model: str = DEFAULT_MODEL,
        timeout: float = 60.0,
        base_url: str | None = None,
    ) -> None:
        self._model = model
        self._client = anthropic.AsyncAnthropic(
            api_key=api_key,
            base_url=base_url,
            timeout=timeout,
            max_retries=0,
        )

    def _params(self, request: GenerateRequest) -> dict:
        params: dict = {
            "model": request.model or self._model,
            "max_tokens": request.max_output_tokens,
            "messages": [{"role": message.role, "content": message.content} for message in request.messages],
        }
        if request.system:
            params["system"] = request.system
        return params

    def _result(self, message: anthropic.types.Message) -> GenerateResult:
        text = "".join(block.text for block in message.content if block.type == "text")
        return GenerateResult(
            provider=self.name,
            model=message.model,
            text=text,
            finish_reason=_FINISH_REASONS.get(message.stop_reason or "", FinishReason.OTHER),
            usage=Usage(input_tokens=message.usage.input_tokens, output_tokens=message.usage.output_tokens),
        )

    def _error(self, error: anthropic.APIError) -> ProviderError:
        # Eng aniq turdan umumiyga: vaqt tugashi ulanish xatosining xususiy holi.
        if isinstance(error, anthropic.APITimeoutError):
            kind = ErrorKind.TIMEOUT
        elif isinstance(error, anthropic.APIConnectionError):
            kind = ErrorKind.UNAVAILABLE
        elif isinstance(error, anthropic.RateLimitError):
            kind = ErrorKind.RATE_LIMITED
        elif isinstance(error, anthropic.AuthenticationError | anthropic.PermissionDeniedError):
            kind = ErrorKind.AUTH
        elif isinstance(error, anthropic.APIStatusError):
            kind = ErrorKind.UNAVAILABLE if error.status_code >= 500 else ErrorKind.INVALID_REQUEST
        else:
            kind = ErrorKind.UNAVAILABLE
        return ProviderError(self.name, kind, type(error).__name__)

    async def generate(self, request: GenerateRequest) -> GenerateResult:
        try:
            message = await self._client.messages.create(**self._params(request))
        except anthropic.APIError as error:
            raise self._error(error) from error
        return self._result(message)

    async def stream(self, request: GenerateRequest) -> AsyncIterator[StreamEvent]:
        try:
            async with self._client.messages.stream(**self._params(request)) as stream:
                async for text in stream.text_stream:
                    yield TextDelta(text=text)
                message = await stream.get_final_message()
        except anthropic.APIError as error:
            raise self._error(error) from error
        yield StreamCompleted(result=self._result(message))
