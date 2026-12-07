"""Salomatlik manzili (`GET /ai/health`)."""

from __future__ import annotations

from datetime import datetime

from fastapi.testclient import TestClient

from pilla_ai.config import load_settings
from pilla_ai.main import create_app

KEY = "sk-test-FAQAT-SINOV-UCHUN-0123456789"


def client(env: dict[str, str]) -> TestClient:
    return TestClient(create_app(load_settings(env)))


def test_kalitsiz_xizmat_ishlaydi_lekin_ai_sorovlariga_tayyor_emas() -> None:
    response = client({}).get("/ai/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "pilla-ai"
    assert body["ready"] is False
    assert body["providers"] == {
        "claude": "not_configured",
        "openai": "not_configured",
        "gemini": "not_configured",
        "ollama": "not_configured",
    }
    assert body["primary"] is None and body["fallback"] is None
    assert body["draft_prompts_allowed"] is False
    assert body["gemini_tier"] is None and body["paid_providers_allowed"] is False
    assert datetime.fromisoformat(body["time"].replace("Z", "+00:00")).tzinfo is not None


def test_sozlangan_provayderlar_holati_korsatiladi() -> None:
    body = (
        client(
            {
                "AI_PRIMARY_PROVIDER": "claude",
                "AI_FALLBACK_PROVIDER": "openai",
                "ANTHROPIC_API_KEY": KEY,
                "OPENAI_API_KEY": KEY,
                "AI_OPENAI_MODEL": "maxfiy-bolmagan-model-nomi",
                "AI_ALLOW_PAID_PROVIDERS": "true",
            }
        )
        .get("/ai/health")
        .json()
    )
    assert body["ready"] is True
    assert body["providers"] == {
        "claude": "configured",
        "openai": "configured",
        "gemini": "not_configured",
        "ollama": "not_configured",
    }
    assert (body["primary"], body["fallback"]) == ("claude", "openai")


def test_javobda_kalit_va_model_nomi_yoq() -> None:
    response = client(
        {
            "AI_PRIMARY_PROVIDER": "openai",
            "OPENAI_API_KEY": KEY,
            "AI_OPENAI_MODEL": "ichki-model-nomi",
            "AI_ALLOW_PAID_PROVIDERS": "true",
        }
    ).get("/ai/health")
    assert KEY not in response.text
    assert "ichki-model-nomi" not in response.text


def test_salomatlik_tekshiruvi_provayderga_sorov_yubormaydi() -> None:
    # Kalit soxta va tarmoqqa chiqish yo'q: manzil baribir darhol javob beradi.
    app = create_app(
        load_settings(
            {"AI_PRIMARY_PROVIDER": "claude", "ANTHROPIC_API_KEY": KEY, "AI_ALLOW_PAID_PROVIDERS": "true"}
        )
    )
    assert TestClient(app).get("/ai/health").status_code == 200


def test_hujjat_sahifalari_va_boshqa_manzillar_yoq() -> None:
    http = client({})
    for path in ("/docs", "/redoc", "/openapi.json", "/health", "/ai", "/"):
        assert http.get(path).status_code == 404, path
    assert http.post("/ai/health").status_code == 405
