"""Next.js serveri ↔ AI xizmati ichki autentifikatsiyasi (AI-01). Bu modul hujjati — WEB uchun shartnoma.

AI xizmatini faqat PILLA'ning Next.js serveri chaqiradi; brauzer uni bevosita ko'rmaydi va sirni bilmaydi.
Foydalanuvchini himoyalangan manzil o'zi aniqlamaydi: Next.js seansdan olib, imzolangan sarlavhada uzatadi.

Sozlama: `AI_INTERNAL_SECRET` — ikkala muhitda bir xil qiymat, kamida 32 belgi, `NEXT_PUBLIC_` siz. Berilmasa
himoyalangan manzillar `503 internal_auth_not_configured` qaytaradi (yopiq). `GET /ai/health` imzosiz ochiq.

Sarlavhalar: `X-Pilla-Timestamp` (unix soniya), `X-Pilla-Nonce` (har so'rovga yangi, 16-64 belgi A-Za-z0-9_-),
`X-Pilla-User` (foydalanuvchi id, 1-128 belgi), `X-Pilla-Signature` (64 kichik hex).

Imzo:
    bodyDigest = hex(SHA-256(tana baytlari))        # tana bo'sh bo'lsa ham hisoblanadi
    message    = "v1" \n METHOD \n path \n query \n timestamp \n nonce \n userId \n bodyDigest
    signature  = hex(HMAC-SHA256(AI_INTERNAL_SECRET, message))
`path` domen va so'rov satrisiz; `query` — `?` belgisiz (bo'lmasa bo'sh qator). Yuborilgan tana imzolangan
tana bilan bayt-baytiga bir xil bo'lishi shart.

Tekshiruv tartibi: shakl -> imzo -> vaqt (±60 s) -> nonce avval ko'rilmaganmi. Hamma rad etish —
`401 {"detail": "unauthorized"}`, sabab aytilmaydi. Noto'g'ri imzo nonce'ni "yoqmaydi".

Kelishilgan sinov vektori (tests/test_internal_auth.py da qotirilgan): sir
`sinov-ichki-sir-faqat-test-uchun-0123456789`, `POST /ai/_probe`, so'rov satri yo'q, tana `{}`, foydalanuvchi
`6f1c2a3e-1111-4222-8333-444455556666`, vaqt `1800000000`, nonce `AAAAAAAAAAAAAAAAAAAAAAAA` ->
`7fda9b13c327c2142f1657a9565591d6c91dc4928f3bbdcb2a8dd683e150f9c2`.

Next.js tomoni (Node `crypto`, qo'shimcha paket kerak emas) `sign_request` bilan bir xil algoritmni
takrorlaydi:
    createHmac("sha256", secret)
        .update(["v1", METHOD, path, query, ts, nonce, userId, sha256hex(body)].join("\n"))

Himoyalangan manzilni ulash: `Depends(app.state.require_caller)` -> `Caller(user_id)`.

Cheklovlar: nonce'lar xotirada (bitta jarayon; ko'p nusxada umumiy saqlash kerak); sir rotatsiyasi hozircha
bitta qiymat bilan; tana hajmi cheklanmagan (AI-03 da); rol va budjet bu qatlamda tekshirilmaydi.
Hozircha haqiqiy himoyalangan manzil yo'q (AI-03); testlarda vaqtinchalik `/ai/_probe` ishlatiladi.
"""

from __future__ import annotations

import hashlib
import hmac
import re
import secrets
import time
from collections.abc import Callable
from dataclasses import dataclass
from threading import Lock

from fastapi import HTTPException, Request

VERSION = "v1"
HEADER_TIMESTAMP = "x-pilla-timestamp"
HEADER_NONCE = "x-pilla-nonce"
HEADER_USER = "x-pilla-user"
HEADER_SIGNATURE = "x-pilla-signature"

#: Imzo yaroqli bo'lgan vaqt farqi (soniya), soat siljishiga yo'l qo'yiladi.
MAX_SKEW_SECONDS = 60
MIN_SECRET_LENGTH = 32
#: So'rov tanasining standart yuqori chegarasi (bayt); sozlanadi: `AI_MAX_BODY_BYTES`.
DEFAULT_MAX_BODY_BYTES = 1024 * 1024

_NONCE_RE = re.compile(r"^[A-Za-z0-9_-]{16,64}$")
# Foydalanuvchi identifikatori: UUID yoki shunga o'xshash oddiy belgi qatori; bo'sh joy va yangi qator yo'q.
_USER_RE = re.compile(r"^[A-Za-z0-9_.:-]{1,128}$")
_SIGNATURE_RE = re.compile(r"^[0-9a-f]{64}$")


@dataclass(frozen=True)
class Caller:
    """Tekshiruvdan o'tgan chaqiruvchi: imzolangan foydalanuvchi identifikatori."""

    user_id: str


class NonceStore:
    """Ishlatilgan nonce'lar: bir xil imzoli so'rovni qayta yuborishdan (replay) himoya.

    Xotirada, bitta jarayon uchun. Xizmat bir nechta nusxada ishlasa, umumiy saqlash (masalan, Redis)
    kerak bo'ladi — bu server tanlangandan keyin hal qilinadi.
    """

    def __init__(self, ttl_seconds: float, clock: Callable[[], float] = time.time) -> None:
        self._ttl = ttl_seconds
        self._clock = clock
        self._seen: dict[str, float] = {}
        self._lock = Lock()

    def claim(self, nonce: str) -> bool:
        """Nonce birinchi marta ko'rilsa `True`; takrorlansa `False`."""
        now = self._clock()
        with self._lock:
            self._seen = {n: exp for n, exp in self._seen.items() if exp > now}
            if nonce in self._seen:
                return False
            self._seen[nonce] = now + self._ttl
            return True


def body_digest(body: bytes) -> str:
    return hashlib.sha256(body).hexdigest()


def canonical_string(
    *, method: str, path: str, query: str, timestamp: str, nonce: str, user_id: str, body: bytes
) -> str:
    return "\n".join([VERSION, method.upper(), path, query, timestamp, nonce, user_id, body_digest(body)])


def sign_request(
    secret: str,
    *,
    method: str,
    path: str,
    user_id: str,
    body: bytes = b"",
    query: str = "",
    timestamp: int | None = None,
    nonce: str | None = None,
) -> dict[str, str]:
    """So'rov sarlavhalari. Next.js tomoni shu algoritmni takrorlaydi."""
    ts = str(int(time.time()) if timestamp is None else timestamp)
    nonce = nonce or secrets.token_urlsafe(24)
    message = canonical_string(
        method=method, path=path, query=query, timestamp=ts, nonce=nonce, user_id=user_id, body=body
    )
    signature = hmac.new(secret.encode(), message.encode(), hashlib.sha256).hexdigest()
    return {
        HEADER_TIMESTAMP: ts,
        HEADER_NONCE: nonce,
        HEADER_USER: user_id,
        HEADER_SIGNATURE: signature,
    }


def _unauthorized() -> HTTPException:
    # Rad etish sababi (imzo, vaqt, takror) tashqariga aytilmaydi: tanlab topishga yordam bermaslik uchun.
    return HTTPException(status_code=401, detail="unauthorized")


async def _read_bounded(request: Request, limit: int) -> bytes:
    """Tanani `limit` baytgacha o'qiydi; oshsa 413 (imzo hisoblanmaydi). Content-Length ga ishonilmaydi:
    haqiqiy o'qilgan baytlar sanaladi (chunked so'rovlar uchun ham)."""
    declared = request.headers.get("content-length", "")
    if declared.isdigit() and int(declared) > limit:
        raise HTTPException(status_code=413, detail="body_too_large")
    chunks: list[bytes] = []
    size = 0
    async for chunk in request.stream():
        size += len(chunk)
        if size > limit:
            raise HTTPException(status_code=413, detail="body_too_large")
        chunks.append(chunk)
    body = b"".join(chunks)
    # Starlette keyingi o'qishlar (FastAPI tanani tahlil qilishi) uchun keshdan oladi.
    request._body = body
    return body


def make_dependency(
    secret: str | None,
    *,
    nonces: NonceStore | None = None,
    clock: Callable[[], float] = time.time,
    max_body_bytes: int = DEFAULT_MAX_BODY_BYTES,
) -> Callable[[Request], object]:
    """FastAPI bog'liqligi: `Depends(...)` bilan himoyalangan manzilga ulanadi va `Caller` qaytaradi."""
    store = nonces or NonceStore(MAX_SKEW_SECONDS * 2, clock)
    key = secret.encode() if secret else None

    async def require_internal_caller(request: Request) -> Caller:
        if key is None:
            # Sir berilmagan: hech kimni o'tkazmaymiz.
            raise HTTPException(status_code=503, detail="internal_auth_not_configured")
        headers = request.headers
        timestamp = headers.get(HEADER_TIMESTAMP, "")
        nonce = headers.get(HEADER_NONCE, "")
        user_id = headers.get(HEADER_USER, "")
        signature = headers.get(HEADER_SIGNATURE, "")

        if not (
            timestamp.isdigit()
            and _NONCE_RE.match(nonce)
            and _USER_RE.match(user_id)
            and _SIGNATURE_RE.match(signature)
        ):
            raise _unauthorized()

        # Tana faqat sarlavhalar shakli to'g'ri bo'lgandan keyin va chegara ichida o'qiladi.
        body = await _read_bounded(request, max_body_bytes)
        message = canonical_string(
            method=request.method,
            path=request.url.path,
            query=request.url.query,
            timestamp=timestamp,
            nonce=nonce,
            user_id=user_id,
            body=body,
        )
        expected = hmac.new(key, message.encode(), hashlib.sha256).hexdigest()
        # Avval imzo, keyin vaqt va nonce: noto'g'ri imzo nonce'ni "yoqib yubormaydi".
        if not hmac.compare_digest(expected, signature):
            raise _unauthorized()
        if abs(clock() - int(timestamp)) > MAX_SKEW_SECONDS:
            raise _unauthorized()
        if not store.claim(nonce):
            raise _unauthorized()
        return Caller(user_id=user_id)

    return require_internal_caller
