"""`POST /ai/mentor` — ko'p agentli mentor manzili.

`/ai/generate` bilan bir xil himoya: faqat imzolangan so'rov (internal_auth), tana hajmi chegarasi
(middleware), tezlik va budjet chegarasi provayderga yuborishdan oldin, provayder xato matni tashqariga
chiqmaydi. Qo'shimcha: agentlarning hech biri uchun ishlatsa bo'ladigan prompt bo'lmasa (tasdiqlanmagan va
`AI_ALLOW_DRAFT_PROMPTS` o'chiq) — `503 prompt_not_approved`, provayderga hech narsa yuborilmaydi.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, FastAPI, HTTPException
from fastapi.responses import JSONResponse

from ..gateway import ProviderGateway
from ..generate import provider_failure
from ..internal_auth import Caller
from ..limits import CallCount, LimitExceeded, UsageGuard, counting_calls
from ..pii import Scrubbed, scrub_text
from ..tasks import PromptNotApproved
from .orchestrator import Mentor, MentorFailed
from .schema import MentorBody


def _scrub(body: MentorBody) -> tuple[MentorBody, Scrubbed]:
    """Modelga boradigan har bir foydalanuvchi maydoni (savol, ilova nomi va matni, manba sarlavhasi va
    parchasi) dagi shaxsiy ma'lumot almashtiriladi (yoqilgan bo'lsa). Javobda belgilar asliga qaytariladi."""
    state = Scrubbed()
    names = tuple(body.known_names)

    def clean(text: str) -> str:
        return scrub_text(text, state, names)

    attachments = [
        a.model_copy(update={"name": clean(a.name), "text": clean(a.text) if a.text else a.text})
        for a in body.attachments
    ]
    sources = [
        s.model_copy(update={"title": clean(s.title), "excerpt": clean(s.excerpt)}) for s in body.sources
    ]
    question = clean(body.question)
    return body.model_copy(
        update={"question": question, "attachments": attachments, "sources": sources}
    ), state


def register(app: FastAPI) -> None:
    router = APIRouter()
    caller_dep = Depends(app.state.require_caller)

    @router.post("/ai/mentor")
    async def mentor(body: MentorBody, caller: Caller = caller_dep) -> JSONResponse:
        gateway: ProviderGateway | None = app.state.gateway
        if gateway is None:
            raise HTTPException(status_code=503, detail="ai_not_ready")
        settings = app.state.settings
        request_id = uuid.uuid4().hex
        runner = Mentor(
            gateway,
            app.state.prompt_registry,
            allow_draft=settings.allow_draft_prompts,
            request_id=request_id,
        )
        try:
            prompts = runner.resolve_prompts()
        except PromptNotApproved:
            raise HTTPException(status_code=503, detail="prompt_not_approved") from None

        guard: UsageGuard = app.state.usage_guard
        try:
            reservation = guard.check(
                caller.user_id, reserve_tokens=runner.reserve_tokens(body, prompts), calls=runner.max_calls()
            )
        except LimitExceeded as error:
            headers = {"Retry-After": str(error.retry_after)} if error.retry_after else None
            raise HTTPException(status_code=429, detail=error.kind, headers=headers) from None

        # Provayderga ketgan har bir chaqiruv (agentlar, audit, qayta urinishlar) — kunlik kvota hisobi uchun.
        calls = CallCount()
        state: Scrubbed | None = None
        if settings.pii_scrub_enabled:
            body, state = _scrub(body)
        try:
            with counting_calls(calls):
                result = await runner.run(body, prompts)
        except MentorFailed as error:
            # Bajarilgan qadamlar haqiqatan sarflangan: budjetga yoziladi; qolgani qaytariladi.
            if error.usage.input_tokens or error.usage.output_tokens:
                guard.record(caller.user_id, error.usage, reservation, calls_used=calls.value)
            else:
                guard.release(reservation, calls_used=calls.value)
            raise provider_failure(error.kind) from error
        except BaseException:
            guard.release(reservation, calls_used=calls.value)
            raise
        cost = guard.record(caller.user_id, result.usage, reservation, calls_used=calls.value)
        restore = state.restore if state else (lambda text: text)
        return JSONResponse(result.payload(cost, restore=restore, scrub_on=state is not None))

    app.include_router(router)
