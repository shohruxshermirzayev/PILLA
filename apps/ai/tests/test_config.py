"""Sozlamalar: muhit o'zgaruvchilaridan o'qish va tekshirish."""

from __future__ import annotations

import pytest

from pilla_ai.config import SettingsError, load_settings
from pilla_ai.gateway import ProviderGateway
from pilla_ai.registry import build_gateway, provider_states

KEY = "sk-test-FAQAT-SINOV-UCHUN-0123456789"
# Pullik provayderlar faqat aniq ruxsat bilan (config.PAID_PROVIDERS); Gemini ixtiyoriy model bilan — paid
# tarifda.
PAID = {"AI_ALLOW_PAID_PROVIDERS": "true", "AI_GEMINI_TIER": "paid"}


def test_hech_narsa_berilmasa_xizmat_ishga_tushadi_lekin_tayyor_emas() -> None:
    settings = load_settings({})
    assert settings.primary_provider is None
    assert settings.timeout_seconds == 60.0 and settings.max_retries == 2
    assert build_gateway(settings) is None
    assert provider_states(settings) == {
        "claude": "not_configured",
        "openai": "not_configured",
        "gemini": "not_configured",
        "ollama": "not_configured",
    }


def test_bosh_qiymat_berilmagan_deb_hisoblanadi() -> None:
    settings = load_settings({"AI_PRIMARY_PROVIDER": "  ", "ANTHROPIC_API_KEY": ""})
    assert settings.primary_provider is None and settings.anthropic_api_key is None


def test_claude_uchun_kalit_yetarli_standart_model_bor() -> None:
    settings = load_settings({"AI_PRIMARY_PROVIDER": "claude", "ANTHROPIC_API_KEY": KEY, **PAID})
    assert settings.claude_model == "claude-opus-5-5"
    assert provider_states(settings)["claude"] == "configured"
    assert isinstance(build_gateway(settings), ProviderGateway)


@pytest.mark.parametrize(
    ("provider", "key_name", "model_name"),
    [("openai", "OPENAI_API_KEY", "AI_OPENAI_MODEL"), ("gemini", "GEMINI_API_KEY", "AI_GEMINI_MODEL")],
)
def test_openai_va_gemini_uchun_model_nomi_ham_majburiy(
    provider: str, key_name: str, model_name: str
) -> None:
    with pytest.raises(SettingsError) as error:
        load_settings({"AI_PRIMARY_PROVIDER": provider, key_name: KEY, **PAID})
    assert error.value.variables == ["AI_PRIMARY_PROVIDER"]

    settings = load_settings(
        {"AI_PRIMARY_PROVIDER": provider, key_name: KEY, model_name: "sinov-modeli", **PAID}
    )
    assert provider_states(settings)[provider] == "configured"
    assert isinstance(build_gateway(settings), ProviderGateway)


def test_tanlangan_provayder_kalitsiz_bolsa_ishga_tushmaydi() -> None:
    with pytest.raises(SettingsError) as error:
        load_settings({"AI_PRIMARY_PROVIDER": "claude"})
    assert error.value.variables == ["AI_PRIMARY_PROVIDER"]


def test_zaxira_asosiysiz_yoki_asosiy_bilan_bir_xil_bolishi_mumkin_emas() -> None:
    with pytest.raises(SettingsError) as alone:
        load_settings({"AI_FALLBACK_PROVIDER": "claude", "ANTHROPIC_API_KEY": KEY})
    assert alone.value.variables == ["AI_FALLBACK_PROVIDER"]

    with pytest.raises(SettingsError) as same:
        load_settings(
            {"AI_PRIMARY_PROVIDER": "claude", "AI_FALLBACK_PROVIDER": "claude", "ANTHROPIC_API_KEY": KEY}
        )
    assert same.value.variables == ["AI_FALLBACK_PROVIDER"]


def test_asosiy_va_zaxira_provayder() -> None:
    settings = load_settings(
        {
            "AI_PRIMARY_PROVIDER": "claude",
            "AI_FALLBACK_PROVIDER": "gemini",
            "ANTHROPIC_API_KEY": KEY,
            "GEMINI_API_KEY": KEY,
            "AI_GEMINI_MODEL": "sinov-modeli",
            "AI_TIMEOUT_SECONDS": "30",
            "AI_MAX_RETRIES": "1",
            **PAID,
        }
    )
    assert (settings.primary_provider, settings.fallback_provider) == ("claude", "gemini")
    assert settings.timeout_seconds == 30.0 and settings.max_retries == 1


def test_soxta_provayder_faqat_aniq_ruxsat_bilan() -> None:
    with pytest.raises(SettingsError):
        load_settings({"AI_PRIMARY_PROVIDER": "fake"})
    settings = load_settings({"AI_PRIMARY_PROVIDER": "fake", "AI_ALLOW_FAKE_PROVIDER": "true"})
    assert isinstance(build_gateway(settings), ProviderGateway)
    # Soxta provayder holat hisobotida ko'rinmaydi.
    assert "fake" not in provider_states(settings)


@pytest.mark.parametrize(
    ("name", "value"),
    [
        ("AI_PRIMARY_PROVIDER", "mistral"),
        ("AI_TIMEOUT_SECONDS", "0"),
        ("AI_TIMEOUT_SECONDS", "tez"),
        ("AI_MAX_RETRIES", "9"),
        ("AI_MAX_RETRIES", "-1"),
    ],
)
def test_notogri_qiymat_rad_etiladi_xabarda_faqat_nom(name: str, value: str) -> None:
    with pytest.raises(SettingsError) as error:
        load_settings({name: value})
    assert error.value.variables == [name]
    assert value not in str(error.value) or value in name


def test_kalit_chop_etilganda_korinmaydi() -> None:
    settings = load_settings({"AI_PRIMARY_PROVIDER": "claude", "ANTHROPIC_API_KEY": KEY, **PAID})
    for text in (repr(settings), str(settings), settings.model_dump_json()):
        assert KEY not in text
