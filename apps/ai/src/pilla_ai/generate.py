"""Matn yaratish manzillari (AI-03): `POST /ai/generate` (oddiy) va `POST /ai/generate/stream` (SSE).

Qoidalar:
* Faqat Next.js serveri chaqiradi (ichki autentifikatsiya, `internal_auth`); foydalanuvchi — imzolangan.
* AI rasmiy baho qo'ymaydi: har javobda `official: false`; so'rovda baho/model tanlash maydonlari yo'q
  (noma'lum maydon rad etiladi).
* Zaxira model yashirilmaydi: javobda haqiqiy `provider`, `model` va `fallback_used`.
* Chegaralar (tezlik, budjet) provayderga yuborishdan oldin tekshiriladi: oshsa pul sarflanmaydi.
* Provayder xato matni tashqariga chiqmaydi: faqat umumiy xato turi. Oqim uzilsa "done" yuborilmaydi.
* Manba (AI-09): ixtiyoriy `sources`; javobda `citations` (ko'rsatilgan manba id'lari), `unknown_citations`
  (berilmagan id'lar — belgilanadi) va `grounded`. Manba berilmasa `grounded: false`. Faktlar to'g'riligi
  tekshirilmaydi (sources.py).
"""

from __future__ import annotations

import json
from collections.abc import AsyncIterator
from typing import Any

from fastapi import APIRouter, Depends, FastAPI, HTTPException
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, model_validator

from .gateway import AllProvidersFailed, GatewayResult, ProviderGateway, StreamInterrupted
from .internal_auth import Caller
from .limits import LimitExceeded, Reservation, UsageGuard
from .pii import Scrubbed, StreamRestorer, scrub_request
from .providers.base import ChatMessage, ErrorKind, GenerateRequest, TextDelta
from .sources import MAX_SOURCES, Source, check_citations, sources_instruction

MAX_MESSAGES = 50
MAX_CONTENT_CHARS = 20_000
MAX_OUTPUT_TOKENS = 4096


class GenerateBody(BaseModel):
    """So'rov tanasi. Noma'lum maydon (model, baho va h.k.) rad etiladi."""

    model_config = ConfigDict(extra="forbid")

    messages: list[ChatMessage] = Field(min_length=1, max_length=MAX_MESSAGES)
    system: str | None = Field(default=None, max_length=MAX_CONTENT_CHARS)
    max_output_tokens: int = Field(default=1024, gt=0, le=MAX_OUTPUT_TOKENS)
    # Almashtiriladigan ismlar (faqat shaxsiy ma'lumotni olib tashlash yoqilgan bo'lsa; aks holda e'tiborsiz).
    known_names: list[str] = Field(default_factory=list, max_length=20)
    # Ixtiyoriy manbalar: berilsa model faqat shulardan foydalanishi va iqtibos keltirishi so'raladi.
    sources: list[Source] = Field(default_factory=list, max_length=MAX_SOURCES)

    @model_validator(mode="after")
    def _first_message_is_from_user(self) -> GenerateBody:
        if self.messages[0].role != "user":
            raise ValueError("birinchi xabar foydalanuvchidan bo'lishi kerak")
        return self

    @model_validator(mode="after")
    def _source_ids_are_unique(self) -> GenerateBody:
        ids = [source.id for source in self.sources]
        if len(ids) != len(set(ids)):
            raise ValueError("manba id'lari takrorlanmasligi kerak")
        return self

    def to_request(self) -> GenerateRequest:
        system = self.system
        if self.sources:
            block = sources_instruction(self.sources)
            system = f"{system}\n\n{block}" if system else block
        return GenerateRequest(
            messages=tuple(self.messages), system=system, max_output_tokens=self.max_output_tokens
        )


def _validate_sizes(body: GenerateBody) -> None:
    if any(len(m.content) > MAX_CONTENT_CHARS for m in body.messages):
        raise HTTPException(status_code=422, detail="message_too_long")


def _result_payload(
    outcome: GatewayResult,
    cost: Any,
    state: Scrubbed | None = None,
    scrub_on: bool = False,
    sources: list[Source] | None = None,
) -> dict[str, Any]:
    result = outcome.result
    text = state.restore(result.text) if state else result.text
    check = check_citations(text, sources or [])
    return {
        "text": text,
        "provider": result.provider,
        "model": result.model,
        "fallback_used": outcome.fallback_used,
        "finish_reason": result.finish_reason.value,
        "usage": {"input_tokens": result.usage.input_tokens, "output_tokens": result.usage.output_tokens},
        "estimated_cost_usd": None if cost is None else str(cost),
        # AI rasmiy baho qo'ymaydi: bu javob maslahat/qoralama, rasmiy natija emas.
        "official": False,
        "citations": list(check.citations),
        "unknown_citations": list(check.unknown),
        "grounded": check.grounded,
        "pii_scrub": "enabled" if scrub_on else "disabled",
    }


def provider_failure(kind: str) -> HTTPException:
    """Provayder javob bermadi. Provayder kvotasi tugagan (429) bo'lsa — alohida, tushunarli kod:
    foydalanuvchiga
    «bepul AI limiti tugadi, keyinroq urinib ko'ring» deyiladi (umumiy «xizmat ishlamayapti» emas)."""
    if kind == ErrorKind.RATE_LIMITED.value:
        return HTTPException(status_code=429, detail="ai_quota_exhausted")
    return HTTPException(status_code=502, detail="provider_unavailable")


def _limit_error(error: LimitExceeded) -> HTTPException:
    headers = {"Retry-After": str(error.retry_after)} if error.retry_after else None
    return HTTPException(status_code=429, detail=error.kind, headers=headers)


def register(app: FastAPI) -> None:
    """Manzillarni ilovaga ulaydi. Gateway va guard `app.state` dan o'qiladi (testlarda almashtiriladi)."""
    router = APIRouter()
    caller_dep = Depends(app.state.require_caller)

    def gateway() -> ProviderGateway:
        gw: ProviderGateway | None = app.state.gateway
        if gw is None:
            raise HTTPException(status_code=503, detail="ai_not_ready")
        return gw

    def guard() -> UsageGuard:
        return app.state.usage_guard

    def prepare(body: GenerateBody) -> tuple[GenerateRequest, Scrubbed | None]:
        """So'rov provayderga ketadigan ko'rinishda; shaxsiy ma'lumotni almashtirish yoqilgan bo'lsagina."""
        request = body.to_request()
        if not app.state.settings.pii_scrub_enabled:
            return request, None
        return scrub_request(request, tuple(body.known_names))

    def admit(body: GenerateBody, caller: Caller) -> tuple[ProviderGateway, UsageGuard, Reservation]:
        _validate_sizes(body)
        gw = gateway()
        g = guard()
        try:
            reservation = g.check(caller.user_id, reserve_tokens=body.max_output_tokens)
        except LimitExceeded as error:
            raise _limit_error(error) from None
        return gw, g, reservation

    @router.post("/ai/generate")
    async def generate(body: GenerateBody, caller: Caller = caller_dep) -> JSONResponse:
        gw, g, reservation = admit(body, caller)
        request, state = prepare(body)
        scrub_on = state is not None
        try:
            outcome = await gw.generate(request)
        except AllProvidersFailed as error:
            g.release(reservation, calls_used=len(error.attempts))
            raise provider_failure(error.kind.value) from error
        except BaseException:
            g.release(reservation)  # uzilish/bekor qilish: band qilingan miqdor qaytariladi
            raise
        cost = g.record(caller.user_id, outcome.result.usage, reservation, calls_used=len(outcome.attempts))
        return JSONResponse(_result_payload(outcome, cost, state, scrub_on, body.sources))

    @router.post("/ai/generate/stream")
    async def generate_stream(body: GenerateBody, caller: Caller = caller_dep) -> StreamingResponse:
        gw, g, reservation = admit(body, caller)
        request, state = prepare(body)
        scrub_on = state is not None
        events = gw.stream(request).__aiter__()
        restorer = StreamRestorer(state) if state else None
        calls_used: int | None = None
        # Birinchi hodisani oqim boshlanishidan oldin olamiz: provayder umuman javob bermasa, to'g'ri
        # HTTP xato qaytadi (oqim boshlangach status o'zgarmaydi).
        try:
            first = await events.__anext__()
        except AllProvidersFailed as error:
            g.release(reservation, calls_used=len(error.attempts))
            raise provider_failure(error.kind.value) from error
        except BaseException:
            g.release(reservation)
            raise

        async def sse() -> AsyncIterator[bytes]:
            nonlocal calls_used
            event: Any = first
            settled = False
            try:
                while True:
                    if isinstance(event, TextDelta):
                        text = restorer.feed(event.text) if restorer else event.text
                        if text:
                            yield _sse("delta", {"text": text})
                    else:
                        cost = g.record(
                            caller.user_id, event.result.usage, reservation, calls_used=len(event.attempts)
                        )
                        settled = True
                        tail = restorer.flush() if restorer else ""
                        if tail:
                            yield _sse("delta", {"text": tail})
                        yield _sse("done", _result_payload(event, cost, state, scrub_on, body.sources))
                        return
                    event = await events.__anext__()
            except (StreamInterrupted, AllProvidersFailed) as error:
                calls_used = len(error.attempts)
                # Qisman javob to'liq deb ko'rsatilmaydi: "done" yuborilmaydi, boshqa model javobi ulanmaydi.
                yield _sse("error", {"kind": "stream_interrupted", "official": False})
            finally:
                if not settled:
                    # Oqim uzildi yoki mijoz ketdi: qisman sarf hisobga olinmaydi (README'dagi cheklov);
                    # band qilingan miqdor qaytariladi, tezlik chegarasidagi urinish saqlanadi.
                    g.release(reservation, calls_used=calls_used)
                await events.aclose()  # type: ignore[attr-defined]

        return StreamingResponse(
            sse(),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
        )

    app.include_router(router)


def _sse(event: str, data: dict[str, Any]) -> bytes:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n".encode()
