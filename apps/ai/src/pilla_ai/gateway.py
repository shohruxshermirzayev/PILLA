"""Provayder shlyuzi: vaqt chegarasi, cheklangan qayta urinish, zaxira provayder va chaqiruvlar qaydi
(docs/AI_MULTI_AGENT_ARCHITECTURE.md §2).

Qoidalar:
* Har bir chaqiruvga vaqt chegarasi qo'yiladi.
* Qayta urinish faqat vaqtinchalik xatolarda (vaqt tugashi, provayder nosozligi, tezlik chegarasi) va
  cheklangan marta.
* Zaxira provayderga faqat asosiysi ishlamaganda o'tiladi. Noto'g'ri so'rov va rad javobi zaxiraga
  o'tishga asos emas.
* Halollik: natijada javobni haqiqatan bergan provayder va model, shuningdek zaxira ishlatilgani
  ko'rsatiladi. Oqim boshlangach boshqa modelga o'tilmaydi: ikki modelning matni bitta javob sifatida
  ulanmaydi.
* Hech bir provayder javob bermasa, xato otiladi; javob o'ylab topilmaydi.
"""

from __future__ import annotations

import asyncio
import time
from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import dataclass
from typing import Protocol

from .providers.base import (
    FALLBACK_ELIGIBLE,
    ErrorKind,
    GenerateRequest,
    GenerateResult,
    Provider,
    ProviderError,
    StreamCompleted,
    TextDelta,
)


@dataclass(frozen=True)
class Attempt:
    """Bitta provayder chaqiruvining qaydi (keyinchalik `ai_usage` jadvaliga yoziladi)."""

    provider: str
    model: str | None
    # "ok" yoki ErrorKind qiymati.
    outcome: str
    latency_ms: int
    input_tokens: int = 0
    output_tokens: int = 0


@dataclass(frozen=True)
class GatewayResult:
    result: GenerateResult
    # True bo'lsa javobni asosiy emas, zaxira provayder bergan; foydalanuvchiga ko'rsatiladi.
    fallback_used: bool
    attempts: tuple[Attempt, ...]


class AllProvidersFailed(Exception):
    """Asosiy (va bo'lsa zaxira) provayder javob bermadi."""

    def __init__(self, attempts: tuple[Attempt, ...], last: ProviderError) -> None:
        super().__init__(f"provayderlar javob bermadi: {last.kind.value}")
        self.attempts = attempts
        self.kind = last.kind


class StreamInterrupted(Exception):
    """Oqim matn chiqa boshlagandan keyin uzildi. Qisman javob to'liq deb ko'rsatilmasligi kerak."""

    def __init__(self, attempts: tuple[Attempt, ...], last: ProviderError) -> None:
        super().__init__(f"oqim uzildi: {last.kind.value}")
        self.attempts = attempts
        self.kind = last.kind


class CallLog(Protocol):
    def record(self, attempt: Attempt) -> None: ...


def default_backoff(retry: int) -> float:
    """Qayta urinishdan oldingi kutish (soniya): 0.5, 1, 2 ..."""
    return 0.5 * 2 ** (retry - 1)


class ProviderGateway:
    def __init__(
        self,
        primary: Provider,
        fallback: Provider | None = None,
        *,
        timeout: float = 60.0,
        max_retries: int = 2,
        backoff: Callable[[int], float] = default_backoff,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
        log: CallLog | None = None,
        retry_rate_limited: bool = True,
    ) -> None:
        # False — provayder «kvota tugadi» (429) desa qayta urinilmaydi: Gemini Free'da muvaffaqiyatsiz
        # so'rov ham
        # kunlik kvotadan yeydi, qayta urinish faqat kvotani tezroq tugatadi.
        self._retry_rate_limited = retry_rate_limited
        self._providers = [primary] if fallback is None else [primary, fallback]
        self._timeout = timeout
        self._max_retries = max_retries
        self._backoff = backoff
        self._sleep = sleep
        self._log = log

    def _should_retry(self, error: ProviderError) -> bool:
        if error.kind is ErrorKind.RATE_LIMITED and not self._retry_rate_limited:
            return False
        return error.retryable

    def _record(self, attempts: list[Attempt], attempt: Attempt) -> None:
        attempts.append(attempt)
        if self._log is not None:
            self._log.record(attempt)

    @staticmethod
    def _elapsed_ms(started: float) -> int:
        return round((time.monotonic() - started) * 1000)

    def _success(self, request: GenerateRequest, result: GenerateResult, started: float) -> Attempt:
        return Attempt(
            provider=result.provider,
            model=result.model,
            outcome="ok",
            latency_ms=self._elapsed_ms(started),
            input_tokens=result.usage.input_tokens,
            output_tokens=result.usage.output_tokens,
        )

    def _failure(
        self, provider: Provider, request: GenerateRequest, error: ProviderError, started: float
    ) -> Attempt:
        return Attempt(
            provider=provider.name,
            model=request.model,
            outcome=error.kind.value,
            latency_ms=self._elapsed_ms(started),
        )

    async def generate(self, request: GenerateRequest) -> GatewayResult:
        attempts: list[Attempt] = []
        last: ProviderError | None = None

        for index, provider in enumerate(self._providers):
            for retry in range(self._max_retries + 1):
                if retry:
                    await self._sleep(self._backoff(retry))
                started = time.monotonic()
                try:
                    async with asyncio.timeout(self._timeout):
                        result = await provider.generate(request)
                except TimeoutError:
                    last = ProviderError(provider.name, ErrorKind.TIMEOUT, "shlyuz vaqt chegarasi")
                except ProviderError as error:
                    last = error
                else:
                    self._record(attempts, self._success(request, result, started))
                    return GatewayResult(result=result, fallback_used=index > 0, attempts=tuple(attempts))
                self._record(attempts, self._failure(provider, request, last, started))
                if not self._should_retry(last):
                    break
            if last is None or last.kind not in FALLBACK_ELIGIBLE:
                break

        assert last is not None  # noqa: S101 - kamida bitta urinish bo'lgan
        raise AllProvidersFailed(tuple(attempts), last)

    async def stream(self, request: GenerateRequest) -> AsyncIterator[TextDelta | GatewayResult]:
        """Matn bo'laklari, oxirida bitta `GatewayResult`.

        Vaqt chegarasi har bir hodisani kutishga qo'llanadi. Matn chiqa boshlagunga qadar qayta urinish
        va zaxiraga o'tish `generate` dagidek; undan keyin xato `StreamInterrupted` sifatida otiladi.
        """
        attempts: list[Attempt] = []
        last: ProviderError | None = None

        for index, provider in enumerate(self._providers):
            for retry in range(self._max_retries + 1):
                if retry:
                    await self._sleep(self._backoff(retry))
                started = time.monotonic()
                emitted = False
                iterator = provider.stream(request).__aiter__()
                try:
                    while True:
                        try:
                            event = await asyncio.wait_for(iterator.__anext__(), self._timeout)
                        except StopAsyncIteration:
                            raise ProviderError(
                                provider.name, ErrorKind.UNAVAILABLE, "oqim natijasiz tugadi"
                            ) from None
                        except TimeoutError:
                            raise ProviderError(
                                provider.name, ErrorKind.TIMEOUT, "shlyuz vaqt chegarasi"
                            ) from None
                        if isinstance(event, StreamCompleted):
                            self._record(attempts, self._success(request, event.result, started))
                            yield GatewayResult(
                                result=event.result, fallback_used=index > 0, attempts=tuple(attempts)
                            )
                            return
                        emitted = True
                        yield event
                except ProviderError as error:
                    last = error
                    self._record(attempts, self._failure(provider, request, error, started))
                    if emitted:
                        raise StreamInterrupted(tuple(attempts), error) from error
                finally:
                    aclose = getattr(iterator, "aclose", None)
                    if aclose is not None:
                        await aclose()
                if not self._should_retry(last):
                    break
            if last is None or last.kind not in FALLBACK_ELIGIBLE:
                break

        assert last is not None  # noqa: S101 - kamida bitta urinish bo'lgan
        raise AllProvidersFailed(tuple(attempts), last)
