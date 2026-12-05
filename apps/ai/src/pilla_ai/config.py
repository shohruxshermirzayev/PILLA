"""Xizmat sozlamalari: muhit o'zgaruvchilaridan o'qiladi va ishga tushishda tekshiriladi.

Kalitlar faqat shu xizmat muhitida turadi (docs/AI_MULTI_AGENT_ARCHITECTURE.md §2): repozitoriyga,
jurnalga va javoblarga chiqmaydi. `SecretStr` qiymatni tasodifan chop etilishidan saqlaydi.
"""

from __future__ import annotations

import os
from collections.abc import Mapping
from decimal import Decimal
from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    SecretStr,
    ValidationError,
    field_validator,
    model_validator,
)

from .body_limit import DEFAULT_MAX_BODY_BYTES
from .internal_auth import MIN_SECRET_LENGTH
from .limits import Limits, Pricing
from .providers.claude import DEFAULT_MODEL as DEFAULT_CLAUDE_MODEL

ProviderName = Literal["claude", "openai", "gemini", "ollama", "fake"]

#: Lokal yoki sinov provayderlari: ma'lumot tashqariga chiqmaydi va pul sarflanmaydi. Tasdiqlanmagan
#: (qoralama) promptlarga faqat shular bilan ruxsat beriladi (`AI_ALLOW_DRAFT_PROMPTS`).
LOCAL_PROVIDERS: frozenset[str] = frozenset({"ollama", "fake"})

#: Muhit o'zgaruvchisi nomi → sozlama maydoni.
ENV_NAMES = {
    "AI_PRIMARY_PROVIDER": "primary_provider",
    "AI_FALLBACK_PROVIDER": "fallback_provider",
    "ANTHROPIC_API_KEY": "anthropic_api_key",
    "OPENAI_API_KEY": "openai_api_key",
    "GEMINI_API_KEY": "gemini_api_key",
    "AI_CLAUDE_MODEL": "claude_model",
    "AI_OPENAI_MODEL": "openai_model",
    "AI_GEMINI_MODEL": "gemini_model",
    "AI_OLLAMA_URL": "ollama_url",
    "AI_OLLAMA_MODEL": "ollama_model",
    "AI_OLLAMA_THINK": "ollama_think",
    "AI_ALLOW_DRAFT_PROMPTS": "allow_draft_prompts",
    "AI_TIMEOUT_SECONDS": "timeout_seconds",
    "AI_MAX_RETRIES": "max_retries",
    "AI_ALLOW_FAKE_PROVIDER": "allow_fake_provider",
    "AI_INTERNAL_SECRET": "internal_secret",
    "AI_MAX_BODY_BYTES": "max_body_bytes",
    "AI_PII_SCRUB_ENABLED": "pii_scrub_enabled",
    "AI_RATE_LIMIT_PER_MINUTE": "rate_limit_per_minute",
    "AI_DAILY_TOKEN_BUDGET": "daily_token_budget",
    "AI_DAILY_COST_BUDGET_USD": "daily_cost_budget_usd",
    "AI_PRICE_INPUT_PER_MTOK_USD": "price_input_per_mtok_usd",
    "AI_PRICE_OUTPUT_PER_MTOK_USD": "price_output_per_mtok_usd",
}
_FIELD_TO_ENV = {field: env for env, field in ENV_NAMES.items()}


class SettingsError(Exception):
    """Sozlama noto'g'ri. Xabarda faqat o'zgaruvchi nomlari bo'ladi, qiymatlar hech qachon."""

    def __init__(self, variables: list[str], reason: str = "") -> None:
        suffix = f" ({reason})" if reason else ""
        super().__init__(f"Muhit o'zgaruvchilari noto'g'ri: {', '.join(variables)}{suffix}")
        self.variables = variables


class Settings(BaseModel):
    model_config = ConfigDict(frozen=True)

    # Admin belgilaydigan asosiy va zaxira provayder. Asosiysi berilmasa xizmat ishga tushadi,
    # lekin AI so'rovlariga tayyor emas (`/ai/health` da `ready: false`).
    primary_provider: ProviderName | None = None
    fallback_provider: ProviderName | None = None

    anthropic_api_key: SecretStr | None = None
    openai_api_key: SecretStr | None = None
    gemini_api_key: SecretStr | None = None

    claude_model: str = DEFAULT_CLAUDE_MODEL
    # OpenAI va Gemini uchun standart model yo'q: nom sozlamada aniq ko'rsatiladi.
    openai_model: str | None = None
    gemini_model: str | None = None

    # Ollama: lokal, bepul, kalitsiz. Model nomi majburiy (standart yo'q): qaysi model yuklab olinganini
    # faqat shu kompyuter egasi biladi. `think`: "off" (standart, toza javob), "on" yoki "auto"
    # (maydon yuborilmaydi).
    ollama_url: str = "http://127.0.0.1:11434"
    ollama_model: str | None = None
    ollama_think: Literal["off", "on", "auto"] = "off"

    timeout_seconds: float = Field(default=60.0, gt=0, le=600)
    max_retries: int = Field(default=2, ge=0, le=5)

    # Soxta provayder faqat test va lokal ishlab chiqish uchun.
    allow_fake_provider: bool = False

    # Mentor (`/ai/mentor`) uchun Expert tasdiqlamagan QORALAMA promptlarga ruxsat. Standart o'chiq;
    # faqat lokal yoki sinov provayderi (ollama, fake) bilan yoqiladi. Javobda `prompt_status: "draft"`.
    allow_draft_prompts: bool = False

    @field_validator("ollama_url")
    @classmethod
    def _ollama_url_is_http(cls, value: str) -> str:
        if not value.startswith(("http://", "https://")):
            raise ValueError("ollama_url: http(s) manzil bo'lishi kerak")
        return value

    # Next.js serveri bilan umumiy sir (ichki autentifikatsiya). Berilmasa himoyalangan manzillar yopiq.
    internal_secret: SecretStr | None = None
    # So'rov tanasining yuqori chegarasi (bayt); oshsa 413, imzo hisoblanmaydi.
    max_body_bytes: int = Field(default=DEFAULT_MAX_BODY_BYTES, gt=0, le=64 * 1024 * 1024)

    @field_validator("internal_secret")
    @classmethod
    def _internal_secret_is_long_enough(cls, value: SecretStr | None) -> SecretStr | None:
        if value is not None and len(value.get_secret_value()) < MIN_SECRET_LENGTH:
            raise ValueError("internal_secret: juda qisqa")
        return value

    # Provayderga yuborishdan oldin shaxsiy ma'lumotni almashtirish: standart o'chiq (R-03).
    pii_scrub_enabled: bool = False

    # Foydalanuvchi bo'yicha chegaralar; berilmasa shu chegara yo'q. Narxlarni egasi beradi (kodda yo'q).
    rate_limit_per_minute: int | None = Field(default=None, gt=0)
    daily_token_budget: int | None = Field(default=None, gt=0)
    daily_cost_budget_usd: Decimal | None = Field(default=None, gt=0)
    price_input_per_mtok_usd: Decimal | None = Field(default=None, ge=0)
    price_output_per_mtok_usd: Decimal | None = Field(default=None, ge=0)

    def pricing(self) -> Pricing | None:
        if self.price_input_per_mtok_usd is None or self.price_output_per_mtok_usd is None:
            return None
        return Pricing(self.price_input_per_mtok_usd, self.price_output_per_mtok_usd)

    def limits(self) -> Limits:
        return Limits(self.rate_limit_per_minute, self.daily_token_budget, self.daily_cost_budget_usd)

    def configured(self, name: ProviderName) -> bool:
        """Provayderni ishlatish uchun kerakli hamma narsa (kalit, model) berilganmi."""
        if name == "claude":
            return self.anthropic_api_key is not None
        if name == "openai":
            return self.openai_api_key is not None and bool(self.openai_model)
        if name == "gemini":
            return self.gemini_api_key is not None and bool(self.gemini_model)
        if name == "ollama":
            return bool(self.ollama_model)
        return self.allow_fake_provider

    @model_validator(mode="after")
    def _cost_budget_needs_prices(self) -> Settings:
        if self.daily_cost_budget_usd is not None and self.pricing() is None:
            raise ValueError("daily_cost_budget_usd: narxlar berilmagan")
        if (self.price_input_per_mtok_usd is None) != (self.price_output_per_mtok_usd is None):
            raise ValueError("price_input_per_mtok_usd: kirish va chiqish narxi birga berilishi kerak")
        return self

    @model_validator(mode="after")
    def _selected_providers_are_usable(self) -> Settings:
        if self.fallback_provider is not None and self.primary_provider is None:
            raise ValueError("fallback_provider: asosiy provayder berilmagan")
        if self.primary_provider is not None and self.primary_provider == self.fallback_provider:
            raise ValueError("fallback_provider: asosiy provayder bilan bir xil")
        for field in ("primary_provider", "fallback_provider"):
            name = getattr(self, field)
            if name is not None and not self.configured(name):
                raise ValueError(f"{field}: tanlangan provayder uchun kalit yoki model berilmagan")
        return self

    @model_validator(mode="after")
    def _draft_prompts_only_locally(self) -> Settings:
        """Qoralama promptlar to'lovli/tashqi provayderga yuborilmaydi: faqat lokal yoki sinov rejimida."""
        if not self.allow_draft_prompts:
            return self
        selected = {self.primary_provider, self.fallback_provider} - {None}
        if not selected or not selected <= LOCAL_PROVIDERS:
            raise ValueError("allow_draft_prompts: faqat lokal provayder (ollama, fake) bilan ruxsat etiladi")
        return self


def load_settings(env: Mapping[str, str] | None = None) -> Settings:
    source = os.environ if env is None else env
    # Bo'sh qiymat "berilmagan" deb hisoblanadi.
    values = {field: source[name] for name, field in ENV_NAMES.items() if source.get(name, "").strip()}
    try:
        return Settings(**values)
    except ValidationError as error:
        variables: set[str] = set()
        for issue in error.errors(include_input=False, include_context=False, include_url=False):
            location = issue["loc"][0] if issue["loc"] else None
            if location in _FIELD_TO_ENV:
                variables.add(_FIELD_TO_ENV[str(location)])
            else:
                # Maydonlararo tekshiruv: xabar "maydon: sabab" ko'rinishida, qiymatsiz.
                field = str(issue["msg"]).removeprefix("Value error, ").split(":", 1)[0].strip()
                variables.add(_FIELD_TO_ENV.get(field, "AI_PRIMARY_PROVIDER"))
        raise SettingsError(sorted(variables)) from None
