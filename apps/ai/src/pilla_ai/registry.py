"""Sozlamadan provayderlar va shlyuzni yig'adi."""

from __future__ import annotations

from typing import Literal, get_args

from .config import ProviderName, Settings
from .gateway import CallLog, ProviderGateway
from .limits import CallCounter
from .providers.base import Provider
from .providers.claude import ClaudeProvider
from .providers.fake import FakeProvider
from .providers.gemini import GeminiProvider
from .providers.ollama import OllamaProvider
from .providers.openai import OpenAIProvider

#: Haqiqiy provayderlar (soxtasi holat hisobotiga kirmaydi).
REAL_PROVIDERS: tuple[ProviderName, ...] = tuple(name for name in get_args(ProviderName) if name != "fake")

ProviderState = Literal["configured", "not_configured"]


def provider_states(settings: Settings) -> dict[str, ProviderState]:
    """Har bir provayder sozlanganmi. Kalitlarning o'zi hech qachon qaytarilmaydi."""
    return {name: "configured" if settings.configured(name) else "not_configured" for name in REAL_PROVIDERS}


def build_provider(name: ProviderName, settings: Settings) -> Provider:
    if not settings.configured(name):
        raise ValueError(f"provayder sozlanmagan: {name}")
    if name == "claude":
        assert settings.anthropic_api_key is not None  # noqa: S101 - configured() tekshirgan
        return ClaudeProvider(
            settings.anthropic_api_key.get_secret_value(),
            model=settings.claude_model,
            timeout=settings.timeout_seconds,
        )
    if name == "openai":
        assert settings.openai_api_key is not None and settings.openai_model  # noqa: S101
        return OpenAIProvider(
            settings.openai_api_key.get_secret_value(),
            model=settings.openai_model,
            timeout=settings.timeout_seconds,
        )
    if name == "gemini":
        assert settings.gemini_api_key is not None and settings.gemini_model  # noqa: S101
        return GeminiProvider(
            settings.gemini_api_key.get_secret_value(),
            model=settings.gemini_model,
            timeout=settings.timeout_seconds,
        )
    if name == "ollama":
        assert settings.ollama_model  # noqa: S101 - configured() tekshirgan
        return OllamaProvider(
            model=settings.ollama_model,
            base_url=settings.ollama_url,
            timeout=settings.timeout_seconds,
            think={"off": False, "on": True, "auto": None}[settings.ollama_think],
        )
    return FakeProvider()


def build_gateway(settings: Settings, log: CallLog | None = None) -> ProviderGateway | None:
    """Asosiy provayder berilmagan bo'lsa `None`: xizmat AI so'rovlariga tayyor emas."""
    if settings.primary_provider is None:
        return None
    return ProviderGateway(
        build_provider(settings.primary_provider, settings),
        build_provider(settings.fallback_provider, settings) if settings.fallback_provider else None,
        timeout=settings.timeout_seconds,
        max_retries=settings.max_retries,
        # Har bir provayder chaqiruvi joriy so'rov hisoblagichiga (Gemini Free kunlik kvotasi chaqiruvlar
        # bo'yicha hisoblanadi).
        log=log or CallCounter(),
        retry_rate_limited=not settings.gemini_free_selected(),
    )
