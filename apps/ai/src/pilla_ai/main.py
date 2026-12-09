"""FastAPI ilovasi: `/ai/health` (docs/API_SPECIFICATION.md), matn yaratish (`/ai/generate`, generate.py) va
ko'p agentli mentor (`/ai/mentor`, mentor/) va to'lov chekining dastlabki tekshiruvi
(`/ai/payments/receipt-check`, receipts/ — lokal OCR, model chaqirilmaydi).
Model chaqiruvlari `ProviderGateway` orqali.
"""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi import FastAPI

from .body_limit import BodyLimitMiddleware
from .config import Settings, load_settings
from .generate import register as register_generate
from .internal_auth import make_dependency
from .limits import InMemoryUsageStore, SqliteUsageStore, UsageGuard
from .mentor.endpoint import register as register_mentor
from .receipts.endpoint import RECEIPT_MAX_BODY, RECEIPT_PATH
from .receipts.endpoint import register as register_receipts
from .registry import build_gateway, provider_states
from .tasks import default_registry


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()
    # Avtomatik hujjat sahifalari o'chiq: bu ichki xizmat, uning sxemasi tashqariga ko'rsatilmaydi.
    app = FastAPI(title="PILLA AI", docs_url=None, redoc_url=None, openapi_url=None)
    app.state.settings = settings
    # To'lov cheki fayli (5 MB gacha) — alohida chegara; qolgan manzillarga umumiy chegara.
    app.add_middleware(
        BodyLimitMiddleware, max_bytes=settings.max_body_bytes, path_limits={RECEIPT_PATH: RECEIPT_MAX_BODY}
    )
    app.state.gateway = build_gateway(settings)
    # Himoyalangan manzillar `Depends(app.state.require_caller)` bilan ulanadi.
    secret = settings.internal_secret.get_secret_value() if settings.internal_secret else None
    app.state.require_caller = make_dependency(secret)
    store = SqliteUsageStore(settings.usage_db_path) if settings.usage_db_path else InMemoryUsageStore()
    app.state.usage_guard = UsageGuard(settings.limits(), store, pricing=settings.pricing())
    # Promptlar ro'yxati (versiyali). Hozir joy egallovchi va qoralamalar; tasdiqlanganini Expert beradi.
    app.state.prompt_registry = default_registry()
    register_generate(app)
    register_mentor(app)
    register_receipts(app)

    @app.get("/ai/health")
    def health() -> dict:
        """Xizmat va provayderlar holati.

        Provayderlarga so'rov yuborilmaydi (bu pul sarflaydi): faqat sozlangan yoki sozlanmagani
        ko'rsatiladi. Kalitlar va model nomlari javobga chiqmaydi.
        """
        return {
            "status": "ok",
            "service": "pilla-ai",
            "time": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
            # Asosiy provayder sozlangan bo'lsagina AI so'rovlariga tayyor.
            "ready": app.state.gateway is not None,
            "internal_auth": "configured" if settings.internal_secret else "not_configured",
            "providers": provider_states(settings),
            "primary": settings.primary_provider,
            "fallback": settings.fallback_provider,
            # Mentor qoralama (Expert tasdiqlamagan) promptlar bilan ishlayaptimi: UI "sinov rejimi" deydi.
            "draft_prompts_allowed": settings.allow_draft_prompts,
            # Gemini Free tanlangan (bepul tarif: kunlik kvota cheklangan). Pullik provayder ruxsati bormi.
            "gemini_tier": settings.gemini_tier if "gemini" in settings.selected_providers() else None,
            "paid_providers_allowed": settings.allow_paid_providers,
        }

    return app
