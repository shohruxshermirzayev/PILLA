"""FastAPI ilovasi. Hozircha bitta manzil: `/ai/health` (docs/API_SPECIFICATION.md).

Matn yaratish manzillari, orkestrator va agentlar Phase 4 da qo'shiladi; ular `ProviderGateway` ga tayanadi.
"""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi import FastAPI

from .config import Settings, load_settings
from .registry import build_gateway, provider_states


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()
    # Avtomatik hujjat sahifalari o'chiq: bu ichki xizmat, uning sxemasi tashqariga ko'rsatilmaydi.
    app = FastAPI(title="PILLA AI", docs_url=None, redoc_url=None, openapi_url=None)
    app.state.settings = settings
    app.state.gateway = build_gateway(settings)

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
            "providers": provider_states(settings),
            "primary": settings.primary_provider,
            "fallback": settings.fallback_provider,
        }

    return app
