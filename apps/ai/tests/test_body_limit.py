"""So'rov tanasi chegarasi: ASGI middleware, FastAPI'dan oldin (AI-06a-fix)."""

from __future__ import annotations

import asyncio
import json

import pytest
from fastapi.testclient import TestClient

import pilla_ai.internal_auth as auth_module
from pilla_ai.body_limit import BodyLimitMiddleware
from pilla_ai.config import load_settings
from pilla_ai.gateway import ProviderGateway
from pilla_ai.internal_auth import sign_request
from pilla_ai.main import create_app
from pilla_ai.providers.fake import FakeProvider

SECRET = "sinov-ichki-sir-faqat-test-uchun-0123456789"
USER = "6f1c2a3e-1111-4222-8333-444455556666"
LIMIT = 2000


def make() -> tuple[TestClient, FakeProvider]:
    app = create_app(load_settings({"AI_INTERNAL_SECRET": SECRET, "AI_MAX_BODY_BYTES": str(LIMIT)}))
    fake = FakeProvider()
    app.state.gateway = ProviderGateway(fake)
    return TestClient(app), fake


def big_body() -> bytes:
    return json.dumps({"messages": [{"role": "user", "content": "x" * (LIMIT + 10)}]}).encode()


@pytest.fixture
def auth_calls(monkeypatch: pytest.MonkeyPatch) -> list[int]:
    """Ichki autentifikatsiya hisob-kitobi chaqirilganini sanaydi."""
    calls: list[int] = []
    original = auth_module.canonical_string
    monkeypatch.setattr(auth_module, "canonical_string", lambda **kw: calls.append(1) or original(**kw))
    return calls


@pytest.mark.parametrize("path", ["/ai/generate", "/ai/generate/stream"])
@pytest.mark.parametrize("signed", [False, True])
def test_katta_tana_413_va_autentifikatsiya_hamda_provayder_chaqirilmaydi(
    path: str, signed: bool, auth_calls: list[int]
) -> None:
    http, fake = make()
    raw = big_body()
    headers = sign_request(SECRET, method="POST", path=path, user_id=USER, body=raw) if signed else {}
    auth_calls.clear()  # imzolash testning o'zida hisoblangan
    r = http.post(path, content=raw, headers={**headers, "content-type": "application/json"})
    assert r.status_code == 413 and r.json() == {"detail": "body_too_large"}
    assert auth_calls == [] and fake.calls == []


def test_chunked_katta_tana_413(auth_calls: list[int]) -> None:
    http, fake = make()
    raw = big_body()

    def chunks():  # Content-Length yo'q
        for i in range(0, len(raw), 100):
            yield raw[i : i + 100]

    headers = sign_request(SECRET, method="POST", path="/ai/generate", user_id=USER, body=raw)
    auth_calls.clear()
    r = http.post("/ai/generate", content=chunks(), headers={**headers, "content-type": "application/json"})
    assert r.status_code == 413
    assert auth_calls == [] and fake.calls == []


def test_chegara_ichidagi_sorov_odatdagidek_ishlaydi() -> None:
    http, fake = make()
    raw = json.dumps({"messages": [{"role": "user", "content": "salom"}]}).encode()
    headers = sign_request(SECRET, method="POST", path="/ai/generate", user_id=USER, body=raw)
    r = http.post("/ai/generate", content=raw, headers={**headers, "content-type": "application/json"})
    assert r.status_code == 200 and len(fake.calls) == 1


def test_salomatlik_manziliga_ta_sir_qilmaydi() -> None:
    assert make()[0].get("/ai/health").status_code == 200


def test_cheksiz_oqimdan_chegaradan_keyin_oqish_toxtaydi() -> None:
    """Middleware tanani oxirigacha o'qimaydi: chegaradan oshishi bilan to'xtaydi."""
    pulled = 0
    sent: list[dict] = []

    async def app(scope, receive, send):  # ilova tanani oxirigacha o'qishga urinadi
        while (await receive()).get("more_body"):
            pass

    async def receive() -> dict:
        nonlocal pulled
        pulled += 1
        return {"type": "http.request", "body": b"x" * 100, "more_body": True}

    async def send(message: dict) -> None:
        sent.append(message)

    scope = {"type": "http", "method": "POST", "path": "/", "headers": []}
    asyncio.run(BodyLimitMiddleware(app, max_bytes=1000)(scope, receive, send))
    assert pulled == 11  # 1000 bayt chegarasi 11-bo'lakda oshdi, keyingilari o'qilmadi
    assert sent[0]["status"] == 413
