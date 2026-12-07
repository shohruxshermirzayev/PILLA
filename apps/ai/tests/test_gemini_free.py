"""Gemini Free rejimi: faqat bepul model, pullik provayderga avtomatik o'tish yo'q, shaxsiy ma'lumot
almashtiriladi, butun xizmat bo'yicha kunlik va daqiqalik kvota, kvota tugaganda tushunarli kod.
Tarmoq va haqiqiy kalit kerak emas.
"""

from __future__ import annotations

import asyncio
import json
from datetime import UTC, datetime

import httpx
import pytest
from fastapi.testclient import TestClient

from pilla_ai.config import GEMINI_FREE_MODELS, SettingsError, load_settings
from pilla_ai.gateway import ProviderGateway
from pilla_ai.internal_auth import sign_request
from pilla_ai.limits import (
    InMemoryUsageStore,
    LimitExceeded,
    Limits,
    SqliteUsageStore,
    UsageGuard,
    pacific_day,
)
from pilla_ai.main import create_app
from pilla_ai.providers.base import ErrorKind, GenerateRequest, ProviderError, Usage
from pilla_ai.providers.fake import FakeProvider, Reply
from pilla_ai.providers.gemini import GeminiProvider
from pilla_ai.registry import build_gateway

KEY = "AIza-FAQAT-SINOV-UCHUN-0123456789abcdef"
SECRET = "sinov-ichki-sir-faqat-test-uchun-0123456789"
USER = "6f1c2a3e-1111-4222-8333-444455556666"
FREE = {
    "AI_PRIMARY_PROVIDER": "gemini",
    "GEMINI_API_KEY": KEY,
    "AI_GEMINI_MODEL": "gemini-3.5-flash-lite",
    "AI_PII_SCRUB_ENABLED": "true",
    "AI_GLOBAL_DAILY_REQUESTS": "3",
    "AI_GLOBAL_REQUESTS_PER_MINUTE": "10",
    "AI_RATE_LIMIT_PER_MINUTE": "5",
    "AI_INTERNAL_SECRET": SECRET,
}


def at(text: str) -> float:
    return datetime.fromisoformat(text).replace(tzinfo=UTC).timestamp()


def post(http: TestClient, body: dict, user: str = USER, path: str = "/ai/generate"):
    raw = json.dumps(body).encode()
    headers = sign_request(SECRET, method="POST", path=path, user_id=user, body=raw)
    return http.post(path, content=raw, headers={**headers, "content-type": "application/json"})


async def no_sleep(_: float) -> None:
    return None


# --- sozlama ------------------------------------------------------------------------------------------------


def test_togri_free_sozlama_yuklanadi_tarif_standart_free() -> None:
    settings = load_settings(FREE)
    assert settings.gemini_tier == "free" and settings.gemini_free_selected()
    assert settings.allow_paid_providers is False
    gateway = build_gateway(settings)
    assert isinstance(gateway, ProviderGateway)
    # Free'da provayder 429 qaytarsa qayta urinilmaydi (muvaffaqiyatsiz so'rov ham kvotadan yeydi).
    assert gateway._retry_rate_limited is False


@pytest.mark.parametrize(
    ("change", "variable"),
    [
        ({"AI_GEMINI_MODEL": "gemini-3.8-pro"}, "AI_GEMINI_MODEL"),
        ({"AI_PII_SCRUB_ENABLED": ""}, "AI_PII_SCRUB_ENABLED"),
        ({"AI_GLOBAL_DAILY_REQUESTS": ""}, "AI_GLOBAL_DAILY_REQUESTS"),
        ({"AI_GLOBAL_REQUESTS_PER_MINUTE": ""}, "AI_GLOBAL_REQUESTS_PER_MINUTE"),
        ({"AI_RATE_LIMIT_PER_MINUTE": ""}, "AI_RATE_LIMIT_PER_MINUTE"),
    ],
)
def test_free_himoyalarisiz_xizmat_ishga_tushmaydi(change: dict[str, str], variable: str) -> None:
    with pytest.raises(SettingsError) as error:
        load_settings({**FREE, **change})
    assert error.value.variables == [variable]
    assert KEY not in str(error.value)


def test_tasdiqlangan_bepul_modellar_royxati() -> None:
    assert {"gemini-3.5-flash-lite", "gemini-3.6-flash"} == GEMINI_FREE_MODELS
    for model in GEMINI_FREE_MODELS:
        assert load_settings({**FREE, "AI_GEMINI_MODEL": model}).gemini_model == model


@pytest.mark.parametrize(
    "change",
    [
        # Gemini Free'dan pullik zaxiraga avtomatik o'tish yo'q.
        {"AI_FALLBACK_PROVIDER": "claude", "ANTHROPIC_API_KEY": KEY},
        {"AI_FALLBACK_PROVIDER": "openai", "OPENAI_API_KEY": KEY, "AI_OPENAI_MODEL": "m"},
        # Gemini'ning pullik tarifi ham — ruxsatsiz emas.
        {"AI_GEMINI_TIER": "paid"},
    ],
)
def test_pullik_provayder_aniq_ruxsatsiz_yoqilmaydi(change: dict[str, str]) -> None:
    with pytest.raises(SettingsError):
        load_settings({**FREE, **change})
    # Egasining aniq ruxsati bilan — mumkin.
    assert load_settings({**FREE, **change, "AI_ALLOW_PAID_PROVIDERS": "true"}).allow_paid_providers


def test_bepul_lokal_zaxira_ruxsat_etiladi() -> None:
    settings = load_settings({**FREE, "AI_FALLBACK_PROVIDER": "ollama", "AI_OLLAMA_MODEL": "qwen"})
    assert settings.fallback_provider == "ollama"


def test_health_free_tarifni_korsatadi_kalitsiz() -> None:
    response = TestClient(create_app(load_settings(FREE))).get("/ai/health")
    body = response.json()
    assert body["gemini_tier"] == "free" and body["paid_providers_allowed"] is False
    assert KEY not in response.text


# --- kunlik kvota vaqti


@pytest.mark.parametrize(
    ("utc", "day", "seconds"),
    [
        ("2026-12-07T07:59:00", "2026-12-06", 60),  # qish (PST, UTC-8)
        ("2026-12-07T08:00:00", "2026-12-07", 86400),
        ("2026-07-01T06:59:00", "2026-06-30", 60),  # yoz (PDT, UTC-7)
        ("2026-07-01T07:00:00", "2026-07-01", 86400),
    ],
)
def test_kunlik_kvota_tinch_okeani_vaqti_bilan_yangilanadi(utc: str, day: str, seconds: int) -> None:
    assert pacific_day(at(utc)) == (day, float(seconds))


# --- umumiy chegaralar


def test_umumiy_kunlik_kvota_hamma_foydalanuvchilar_uchun_birga() -> None:
    now = [at("2026-12-07T12:00:00")]
    guard = UsageGuard(Limits(global_daily_requests=2), clock=lambda: now[0])
    guard.check("a")
    guard.check("b")
    with pytest.raises(LimitExceeded) as error:
        guard.check("c")
    assert error.value.kind == "ai_quota_exhausted"
    # 12:00 UTC = 04:00 PST: yarim tungacha 20 soat.
    assert error.value.retry_after == 20 * 3600 + 1
    now[0] = at("2026-12-08T08:00:00")  # Tinch okeani bo'yicha yangi kun
    guard.check("c")


def test_umumiy_daqiqalik_chegara() -> None:
    now = [1000.0]
    guard = UsageGuard(Limits(global_requests_per_minute=2), clock=lambda: now[0])
    guard.check("a")
    guard.check("b")
    with pytest.raises(LimitExceeded) as error:
        guard.check("c")
    assert error.value.kind == "rate_limited" and error.value.retry_after == 61
    now[0] += 61
    guard.check("c")


def test_rad_etilgan_sorov_kvotani_yemaydi() -> None:
    guard = UsageGuard(
        Limits(requests_per_minute=1, global_daily_requests=5), InMemoryUsageStore(), clock=lambda: 50.0
    )
    guard.check("a")
    for _ in range(3):
        with pytest.raises(LimitExceeded):
            guard.check("a")  # foydalanuvchi chegarasi
    for user in ("b", "c", "d", "e"):
        guard.check(user)
    with pytest.raises(LimitExceeded):
        guard.check("f")


def test_kunlik_kvota_chaqiruvlar_boyicha_band_qilinadi_va_haqiqiysi_yoziladi() -> None:
    guard = UsageGuard(Limits(global_daily_requests=10), clock=lambda: at("2026-12-07T12:00:00"))
    # Mentor savoli 11 tagacha chaqiruv qilishi mumkin: 10 lik kvotaga sig'maydi.
    with pytest.raises(LimitExceeded):
        guard.check("a", calls=11)
    first = guard.check("a", calls=6)
    with pytest.raises(LimitExceeded):
        guard.check("b", calls=5)  # 6 tasi band
    guard.record("a", Usage(input_tokens=1, output_tokens=1), first, calls_used=2)  # haqiqatda 2 ta ketdi
    second = guard.check("b", calls=8)  # 2 + 8 = 10
    guard.release(second, calls_used=0)  # noma'lum: band qilingani (8) yoziladi — ehtiyot tomoni
    with pytest.raises(LimitExceeded):
        guard.check("c")


def test_qayta_urinishlar_ham_kunlik_kvotaga_yoziladi() -> None:
    app = create_app(load_settings({**FREE, "AI_GLOBAL_DAILY_REQUESTS": "100"}))
    fake = FakeProvider(
        replies=[Reply(error=ErrorKind.UNAVAILABLE), Reply(error=ErrorKind.UNAVAILABLE), Reply()]
    )
    app.state.gateway = ProviderGateway(fake, max_retries=2, backoff=lambda _: 0, sleep=no_sleep)
    assert post(TestClient(app), {"messages": [{"role": "user", "content": "salom"}]}).status_code == 200
    day, _ = pacific_day(datetime.now(UTC).timestamp())
    assert app.state.usage_guard._store.requests_on("*", day) == 3


def test_sqlite_hisob_qayta_ishga_tushishda_saqlanadi(tmp_path) -> None:
    path = str(tmp_path / "usage.sqlite3")
    clock = lambda: at("2026-12-07T12:00:00")  # noqa: E731
    first = SqliteUsageStore(path)
    guard = UsageGuard(Limits(global_daily_requests=2, requests_per_minute=10), first, clock=clock)
    guard.record("a", Usage(input_tokens=3, output_tokens=2), guard.check("a"))
    reservation = guard.check("b", reserve_tokens=100)
    guard.release(reservation)
    first.close()

    # Yangi jarayon (yangi ombor, o'sha fayl): kunlik hisob nolga tushmagan.
    second = SqliteUsageStore(path)
    again = UsageGuard(Limits(global_daily_requests=2, requests_per_minute=10), second, clock=clock)
    with pytest.raises(LimitExceeded) as error:
        again.check("c")
    assert error.value.kind == "ai_quota_exhausted"
    assert len(second.hits_in_window("a", clock(), 60)) == 1
    second.close()


# --- manzil: kvota tugashi va shaxsiy ma'lumot -------------------------------------------------------------


def test_provayder_kvotasi_tugasa_qayta_urinilmaydi_va_aniq_kod_qaytadi() -> None:
    app = create_app(load_settings(FREE))
    fake = FakeProvider(replies=[Reply(error=ErrorKind.RATE_LIMITED)] * 3)
    app.state.gateway = ProviderGateway(
        fake, max_retries=2, backoff=lambda _: 0, sleep=no_sleep, retry_rate_limited=False
    )
    http = TestClient(app)
    response = post(http, {"messages": [{"role": "user", "content": "salom"}]})
    assert response.status_code == 429
    assert response.json() == {"detail": "ai_quota_exhausted"}
    assert len(fake.calls) == 1


def test_xizmat_kvotasi_tugasa_retry_after_bilan_429() -> None:
    app = create_app(load_settings({**FREE, "AI_GLOBAL_DAILY_REQUESTS": "1"}))
    app.state.gateway = ProviderGateway(FakeProvider(), backoff=lambda _: 0, sleep=no_sleep)
    http = TestClient(app)
    assert post(http, {"messages": [{"role": "user", "content": "salom"}]}).status_code == 200
    blocked = post(http, {"messages": [{"role": "user", "content": "salom"}]}, user=USER.replace("6", "7"))
    assert blocked.status_code == 429
    assert blocked.json() == {"detail": "ai_quota_exhausted"}
    assert int(blocked.headers["retry-after"]) > 0


def gemini_capture() -> tuple[GeminiProvider, list[httpx.Request]]:
    seen: list[httpx.Request] = []

    async def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(
            200,
            json={
                "candidates": [{"content": {"parts": [{"text": "javob ⟦NAME_1⟧"}]}, "finishReason": "STOP"}],
                "usageMetadata": {"promptTokenCount": 5, "candidatesTokenCount": 2},
            },
        )

    provider = GeminiProvider(KEY, model="gemini-3.5-flash-lite", transport=httpx.MockTransport(handler))
    return provider, seen


def test_shaxsiy_malumot_geminiga_yetmaydi_javobda_qaytariladi() -> None:
    app = create_app(load_settings(FREE))
    provider, seen = gemini_capture()
    app.state.gateway = ProviderGateway(provider, retry_rate_limited=False)
    content = "Men Aziza Karimova, email aziza.k@example.uz, tel +998 90 123 45 67, pasport AB1234567"
    response = post(
        TestClient(app),
        {"messages": [{"role": "user", "content": content}], "known_names": ["Aziza Karimova"]},
    )
    assert response.status_code == 200
    sent = seen[0].content.decode()
    for private in ("Aziza", "Karimova", "aziza.k@example.uz", "123 45 67", "AB1234567"):
        assert private not in sent
    assert response.json()["text"] == "javob Aziza Karimova"
    assert response.json()["pii_scrub"] == "enabled"


def test_kalit_url_va_xato_matniga_tushmaydi() -> None:
    requests: list[httpx.Request] = []

    async def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(429, json={"error": {"status": "RESOURCE_EXHAUSTED", "message": KEY}})

    provider = GeminiProvider(KEY, model="gemini-3.5-flash-lite", transport=httpx.MockTransport(handler))
    request = GenerateRequest(messages=({"role": "user", "content": "salom"},), max_output_tokens=10)
    with pytest.raises(ProviderError) as error:
        asyncio.run(provider.generate(request))
    assert error.value.kind is ErrorKind.RATE_LIMITED
    assert KEY not in str(error.value) and KEY not in repr(error.value)
    assert KEY not in str(requests[0].url)
    assert requests[0].headers["x-goog-api-key"] == KEY
