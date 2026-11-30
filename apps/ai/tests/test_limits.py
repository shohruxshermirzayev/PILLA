"""Budjet, tezlik chegarasi va taxminiy narx (AI-02)."""

from __future__ import annotations

from decimal import Decimal

import pytest

from pilla_ai.config import SettingsError, load_settings
from pilla_ai.limits import (
    InMemoryUsageStore,
    LimitExceeded,
    Limits,
    Pricing,
    UsageGuard,
    estimate_cost,
)
from pilla_ai.providers.base import Usage

DAY = 86_400.0
T0 = 1_800_000_000.0  # kun boshiga mos kelmaydi; kun almashishi alohida testda


class Clock:
    def __init__(self, now: float = T0) -> None:
        self.now = now

    def __call__(self) -> float:
        return self.now


PRICING = Pricing(Decimal("2"), Decimal("10"))  # sinov uchun; haqiqiy narx emas


def test_narx_berilmasa_taxminiy_narx_yoq() -> None:
    assert estimate_cost(Usage(input_tokens=1000, output_tokens=1000), None) is None


def test_taxminiy_narx_million_token_hisobida() -> None:
    cost = estimate_cost(Usage(input_tokens=500_000, output_tokens=100_000), PRICING)
    assert cost == Decimal("2.0")  # 0.5*2 + 0.1*10


def test_tezlik_chegarasi_oyna_ichida_oshsa_rad_etadi_va_kutish_vaqtini_aytadi() -> None:
    clock = Clock()
    guard = UsageGuard(Limits(requests_per_minute=2), clock=clock)
    guard.check("u1")
    clock.now += 10
    guard.check("u1")
    with pytest.raises(LimitExceeded) as info:
        guard.check("u1")
    assert info.value.kind == "rate_limited"
    assert info.value.retry_after == 51  # birinchi so'rov 60 s dan keyin chiqadi


def test_tezlik_chegarasi_oyna_otgach_yana_ochiladi() -> None:
    clock = Clock()
    guard = UsageGuard(Limits(requests_per_minute=1), clock=clock)
    guard.check("u1")
    clock.now += 61
    guard.check("u1")


def test_tezlik_chegarasi_foydalanuvchilar_orasida_alohida() -> None:
    guard = UsageGuard(Limits(requests_per_minute=1), clock=Clock())
    guard.check("u1")
    guard.check("u2")
    with pytest.raises(LimitExceeded):
        guard.check("u1")


def test_rad_etilgan_sorov_oynani_band_qilmaydi() -> None:
    clock = Clock()
    guard = UsageGuard(Limits(requests_per_minute=5, daily_token_budget=100), clock=clock)
    for _ in range(10):
        with pytest.raises(LimitExceeded):
            guard.check("u1", reserve_tokens=101)
    guard.check("u1", reserve_tokens=50)  # oyna rad etilganlar bilan to'lmagan


def test_kunlik_token_budjeti_sarf_va_zahira_bilan_hisoblanadi() -> None:
    guard = UsageGuard(Limits(daily_token_budget=1000), clock=Clock())
    reservation = guard.check("u1", reserve_tokens=500)
    guard.record("u1", Usage(input_tokens=300, output_tokens=400), reservation)
    guard.check("u1", reserve_tokens=300)  # 700 + 300 = 1000 — chegarada, oshmagan
    with pytest.raises(LimitExceeded) as info:
        guard.check("u1", reserve_tokens=301)
    assert info.value.kind == "budget_exceeded" and info.value.retry_after is None


def test_budjet_kun_almashganda_yangilanadi() -> None:
    clock = Clock()
    guard = UsageGuard(Limits(daily_token_budget=100), clock=clock)
    guard.record("u1", Usage(input_tokens=100, output_tokens=0))
    with pytest.raises(LimitExceeded):
        guard.check("u1", reserve_tokens=1)
    clock.now += DAY
    guard.check("u1", reserve_tokens=1)


def test_pul_budjeti_taxminiy_narx_bilan_ishlaydi() -> None:
    guard = UsageGuard(Limits(daily_cost_budget=Decimal("1")), pricing=PRICING, clock=Clock())
    guard.check("u1")
    assert guard.record("u1", Usage(input_tokens=500_000, output_tokens=0)) == Decimal("1")
    with pytest.raises(LimitExceeded) as info:
        guard.check("u1")
    assert info.value.kind == "budget_exceeded"


def test_pul_budjeti_narxsiz_qabul_qilinmaydi() -> None:
    with pytest.raises(ValueError):
        UsageGuard(Limits(daily_cost_budget=Decimal("1")))


def test_chegarasiz_guard_hech_narsani_rad_etmaydi() -> None:
    guard = UsageGuard(Limits(), clock=Clock())
    for _ in range(1000):
        guard.check("u1", reserve_tokens=10**6)
    assert guard.record("u1", Usage(input_tokens=1, output_tokens=1)) is None


def test_saqlash_interfeysi_almashtirilishi_mumkin() -> None:
    store = InMemoryUsageStore()
    guard = UsageGuard(Limits(daily_token_budget=10), store=store, clock=Clock())
    guard.record("u1", Usage(input_tokens=10, output_tokens=0))
    other = UsageGuard(Limits(daily_token_budget=10), store=store, clock=Clock())
    with pytest.raises(LimitExceeded):
        other.check("u1", reserve_tokens=1)


def test_sozlamadan_chegara_va_narxlar_oqiladi() -> None:
    s = load_settings(
        {
            "AI_RATE_LIMIT_PER_MINUTE": "5",
            "AI_DAILY_TOKEN_BUDGET": "1000",
            "AI_DAILY_COST_BUDGET_USD": "3.5",
            "AI_PRICE_INPUT_PER_MTOK_USD": "1",
            "AI_PRICE_OUTPUT_PER_MTOK_USD": "5",
        }
    )
    assert s.limits() == Limits(5, 1000, Decimal("3.5"))
    assert s.pricing() == Pricing(Decimal(1), Decimal(5))


def test_sozlamada_narx_yoq_bolsa_taxmin_yoq() -> None:
    s = load_settings({})
    assert s.pricing() is None and s.limits() == Limits()


def test_pul_budjeti_narxsiz_sozlamada_xizmat_ishga_tushmaydi() -> None:
    with pytest.raises(SettingsError) as info:
        load_settings({"AI_DAILY_COST_BUDGET_USD": "3"})
    assert "AI_DAILY_COST_BUDGET_USD" in info.value.variables


def test_faqat_bitta_narx_berilsa_ishga_tushmaydi() -> None:
    with pytest.raises(SettingsError):
        load_settings({"AI_PRICE_INPUT_PER_MTOK_USD": "1"})


@pytest.mark.parametrize("name", ["AI_RATE_LIMIT_PER_MINUTE", "AI_DAILY_TOKEN_BUDGET"])
def test_nol_yoki_manfiy_chegara_rad_etiladi(name: str) -> None:
    for value in ("0", "-1", "abc"):
        with pytest.raises(SettingsError):
            load_settings({name: value})


# --- band qilish (AI-06c) --------------------------------------------------------------------------------


def test_parallel_sorovlar_budjetni_birgalikda_oshira_olmaydi() -> None:
    guard = UsageGuard(Limits(daily_token_budget=1000), clock=Clock())
    first = guard.check("u1", reserve_tokens=600)  # hali yakunlanmagan
    with pytest.raises(LimitExceeded):
        guard.check("u1", reserve_tokens=600)  # sarf 0, lekin 600 band: 1200 > 1000
    guard.record("u1", Usage(input_tokens=100, output_tokens=100), first)
    guard.check("u1", reserve_tokens=800)  # 200 sarf + 800 = 1000


def test_band_qilingan_miqdor_haqiqiy_songa_almashadi_ikki_marta_hisoblanmaydi() -> None:
    guard = UsageGuard(Limits(daily_token_budget=1000), clock=Clock())
    reservation = guard.check("u1", reserve_tokens=900)
    guard.record("u1", Usage(input_tokens=50, output_tokens=50), reservation)
    guard.check("u1", reserve_tokens=900)  # 100 sarf + 900


def test_muvaffaqiyatsiz_sorov_band_qilinganni_qaytaradi_sarf_yozilmaydi() -> None:
    guard = UsageGuard(Limits(daily_token_budget=1000), clock=Clock())
    guard.release(guard.check("u1", reserve_tokens=1000))
    guard.check("u1", reserve_tokens=1000)


def test_pul_budjetida_ham_band_qilingan_hisobga_olinadi() -> None:
    guard = UsageGuard(Limits(daily_cost_budget=Decimal("1")), pricing=PRICING, clock=Clock())
    guard.check("u1", reserve_tokens=60_000)  # chiqish 10 USD/Mtok: 0.6
    with pytest.raises(LimitExceeded):
        guard.check("u1", reserve_tokens=60_000)  # 0.6 + 0.6 > 1


def test_haqiqiy_parallel_oqimlarda_budjet_oshmaydi() -> None:
    from concurrent.futures import ThreadPoolExecutor

    guard = UsageGuard(Limits(daily_token_budget=1000), clock=Clock())

    def attempt(_: int) -> bool:
        try:
            guard.check("u1", reserve_tokens=100)
        except LimitExceeded:
            return False
        return True

    with ThreadPoolExecutor(32) as pool:
        admitted = sum(pool.map(attempt, range(200)))
    assert admitted == 10
