"""`POST /ai/payments/receipt-check` — karta to'lovi chekining dastlabki tekshiruvi (AI Mentor).

Chaqiruvchi: faqat Next.js serveri (ichki HMAC imzo). Tana — chek faylining xom baytlari.
So'rov satrida (imzolanadi): `mime`, `expected_amount`, `card_last4` (kutilgan qabul qiluvchi kartaning
oxirgi 4 raqami, ixtiyoriy), `order_created_at`.
Javob — faqat ajratilgan maydonlar va belgilar (receipts/analyze.py).

Natija — tavsiya: to'lovni tasdiqlash va yuklab olish huquqini ochish faqat Administrator qarori.
Baza buni ham ta'minlaydi: AI natijasi chekni faqat «Administrator tekshiruvida» holatiga o'tkazadi.
Tashqi model chaqirilmaydi, shuning uchun AI budjeti sarflanmaydi.
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Request
from starlette.concurrency import run_in_threadpool

from ..internal_auth import Caller
from .analyze import analyze_text
from .extract import extract_text

logger = logging.getLogger("pilla_ai.receipts")

RECEIPT_PATH = "/ai/payments/receipt-check"
MAX_RECEIPT_BYTES = 5 * 1024 * 1024
#: Tana chegarasi (middleware): fayl + kichik zaxira.
RECEIPT_MAX_BODY = MAX_RECEIPT_BYTES + 1024

_SIGNATURES = {
    "image/png": (b"\x89PNG\r\n\x1a\n",),
    "image/jpeg": (b"\xff\xd8\xff",),
    "application/pdf": (b"%PDF-",),
}


def utcnow() -> datetime:
    return datetime.now(UTC)


def register(app: FastAPI) -> None:
    router = APIRouter()
    caller_dep = Depends(app.state.require_caller)
    app.state.receipt_extractor = extract_text

    @router.post(RECEIPT_PATH)
    async def receipt_check(
        request: Request,
        mime: Annotated[str, Query(pattern=r"^(image/png|image/jpeg|application/pdf)$")],
        expected_amount: Annotated[int, Query(ge=1, le=10_000_000)],
        order_created_at: Annotated[datetime, Query()],
        card_last4: Annotated[str | None, Query(pattern=r"^\d{4}$")] = None,
        caller: Caller = caller_dep,
    ) -> dict:
        body = await request.body()
        if not body or len(body) > MAX_RECEIPT_BYTES or not body.startswith(_SIGNATURES[mime]):
            raise HTTPException(status_code=422, detail="invalid_file")
        created = order_created_at if order_created_at.tzinfo else order_created_at.replace(tzinfo=UTC)
        text = await run_in_threadpool(app.state.receipt_extractor, body, mime)
        result = analyze_text(
            text,
            expected_amount=expected_amount,
            card_last4=card_last4,
            order_created_at=created,
            now=utcnow(),
        )
        # Faqat natija turi va belgilar soni (chek matni, summa va tranzaksiya logga yozilmaydi).
        logger.info("receipt.checked", extra={"verdict": result.verdict, "flags": len(result.flags)})
        return result.as_dict()

    app.include_router(router)
