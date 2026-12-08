"""So'rov tanasi hajmi chegarasi: ASGI middleware, FastAPI'dan OLDIN ishlaydi.

FastAPI tanani Pydantic modelga tahlil qilish uchun dependency'lardan oldin to'liq o'qiydi, shuning
uchun chegara shu yerda bo'lishi shart: aks holda katta tana baribir xotiraga tushadi.
* `Content-Length` chegaradan katta bo'lsa — darhol 413, ilova chaqirilmaydi.
* Aks holda `receive` o'raladi va kelgan baytlar sanaladi (chunked so'rovlar ham): chegaradan oshishi bilan
  o'qish to'xtaydi va 413 qaytadi; tananing qolgan qismi o'qilmaydi.
"""

from __future__ import annotations

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

#: Standart yuqori chegara (bayt); sozlanadi: `AI_MAX_BODY_BYTES`.
DEFAULT_MAX_BODY_BYTES = 1024 * 1024
DETAIL = {"detail": "body_too_large"}


class _BodyTooLarge(BaseException):
    """`receive` ichidan ko'tariladi; faqat shu middleware ushlaydi."""


class BodyLimitMiddleware:
    def __init__(self, app: ASGIApp, max_bytes: int) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        declared = dict(scope["headers"]).get(b"content-length", b"")
        if declared.isdigit() and int(declared) > self.max_bytes:
            await JSONResponse(DETAIL, status_code=413)(scope, receive, send)
            return

        received = 0
        started = False

        async def counting_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > self.max_bytes:
                    raise _BodyTooLarge
            return message

        async def tracking_send(message: Message) -> None:
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
            await send(message)

        try:
            await self.app(scope, counting_receive, tracking_send)
        except _BodyTooLarge:
            if not started:
                await JSONResponse(DETAIL, status_code=413)(scope, receive, send)
