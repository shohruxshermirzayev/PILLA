"""Matn yaratish manzillari (AI-03): soxta provayder bilan; tarmoq va kalit kerak emas."""

from __future__ import annotations

import json
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient

from pilla_ai.config import load_settings
from pilla_ai.gateway import ProviderGateway
from pilla_ai.internal_auth import sign_request
from pilla_ai.limits import Limits, Pricing, UsageGuard
from pilla_ai.main import create_app
from pilla_ai.providers.base import ErrorKind, FinishReason
from pilla_ai.providers.fake import FakeProvider, Reply

SECRET = "sinov-ichki-sir-faqat-test-uchun-0123456789"
USER = "6f1c2a3e-1111-4222-8333-444455556666"
BODY = {"messages": [{"role": "user", "content": "salom dunyo"}]}


async def no_sleep(_: float) -> None:
    return None


def make(primary: FakeProvider | None, fallback: FakeProvider | None = None) -> TestClient:
    app = create_app(load_settings({"AI_INTERNAL_SECRET": SECRET}))
    if primary is not None:
        app.state.gateway = ProviderGateway(
            primary, fallback, backoff=lambda _: 0, sleep=no_sleep, max_retries=1
        )
    return TestClient(app)


def post(http: TestClient, path: str, body: dict | None = None, user: str = USER):
    raw = json.dumps(BODY if body is None else body).encode()
    headers = sign_request(SECRET, method="POST", path=path, user_id=user, body=raw)
    return http.post(path, content=raw, headers={**headers, "content-type": "application/json"})


def events(text: str) -> list[tuple[str, dict]]:
    out = []
    for block in text.strip().split("\n\n"):
        name, data = block.split("\n")
        out.append((name.removeprefix("event: "), json.loads(data.removeprefix("data: "))))
    return out


# --- oddiy javob -----------------------------------------------------------------------------------------


def test_oddiy_javob_provayder_modeli_va_rasmiy_emasligini_korsatadi() -> None:
    fake = FakeProvider(replies=[Reply(text="bu qoralama javob")])
    r = post(make(fake), "/ai/generate")
    assert r.status_code == 200
    body = r.json()
    assert body["text"] == "bu qoralama javob"
    assert (body["provider"], body["model"]) == ("fake", "fake-model")
    assert body["fallback_used"] is False and body["finish_reason"] == "stop"
    assert body["official"] is False
    assert body["estimated_cost_usd"] is None  # narx berilmagan: o'ylab topilmaydi


def test_imzosiz_sorov_rad_etiladi_va_provayderga_yetmaydi() -> None:
    fake = FakeProvider()
    http = make(fake)
    for path in ("/ai/generate", "/ai/generate/stream"):
        assert http.post(path, json=BODY).status_code == 401
    assert fake.calls == []


def test_asosiy_provayder_sozlanmagan_bolsa_503() -> None:
    assert post(make(None), "/ai/generate").json() == {"detail": "ai_not_ready"}


@pytest.mark.parametrize(
    "extra",
    [{"model": "boshqa-model"}, {"grade": 5}, {"official": True}, {"score": 90}],
)
def test_model_baho_va_noma_lum_maydonlar_rad_etiladi(extra: dict) -> None:
    fake = FakeProvider()
    r = post(make(fake), "/ai/generate", {**BODY, **extra})
    assert r.status_code == 422 and fake.calls == []


@pytest.mark.parametrize(
    "body",
    [
        {"messages": []},
        {"messages": [{"role": "assistant", "content": "x"}]},
        {"messages": [{"role": "user", "content": ""}]},
        {**BODY, "max_output_tokens": 0},
        {**BODY, "max_output_tokens": 10**6},
        {"messages": [{"role": "user", "content": "x" * 20_001}]},
    ],
)
def test_notogri_sorov_provayderga_yuborilmaydi(body: dict) -> None:
    fake = FakeProvider()
    assert post(make(fake), "/ai/generate", body).status_code == 422
    assert fake.calls == []


# --- zaxira va xatolar -----------------------------------------------------------------------------------


def test_zaxira_ishlatilsa_bu_yashirilmaydi() -> None:
    primary = FakeProvider(name="asosiy", replies=[Reply(error=ErrorKind.UNAVAILABLE)])
    backup = FakeProvider(name="zaxira", default_model="zaxira-model", replies=[Reply(text="zaxira javobi")])
    body = post(make(primary, backup), "/ai/generate").json()
    assert body["fallback_used"] is True
    assert (body["provider"], body["model"], body["text"]) == ("zaxira", "zaxira-model", "zaxira javobi")


def test_hamma_provayder_ishlamasa_umumiy_xato_va_ichki_sabab_yoq() -> None:
    primary = FakeProvider(replies=[Reply(error=ErrorKind.UNAVAILABLE)])
    r = post(make(primary), "/ai/generate")
    assert r.status_code == 502 and r.json() == {"detail": "provider_unavailable"}
    assert "soxta xato" not in r.text


def test_notogri_sorov_xatosi_zaxiraga_otmaydi() -> None:
    primary = FakeProvider(replies=[Reply(error=ErrorKind.INVALID_REQUEST)])
    backup = FakeProvider(name="zaxira")
    assert post(make(primary, backup), "/ai/generate").status_code == 502
    assert backup.calls == []


def test_rad_javobi_xato_emas_va_zaxiraga_otmaydi() -> None:
    primary = FakeProvider(replies=[Reply(text="", finish_reason=FinishReason.REFUSAL)])
    backup = FakeProvider(name="zaxira")
    r = post(make(primary, backup), "/ai/generate")
    assert (
        r.status_code == 200 and r.json()["finish_reason"] == "refusal" and r.json()["fallback_used"] is False
    )
    assert backup.calls == []


# --- chegaralar va narx ----------------------------------------------------------------------------------


def test_tezlik_chegarasi_oshsa_429_va_provayderga_yuborilmaydi() -> None:
    fake = FakeProvider()
    http = make(fake)
    http.app.state.usage_guard = UsageGuard(Limits(requests_per_minute=1))
    assert post(http, "/ai/generate").status_code == 200
    r = post(http, "/ai/generate")
    assert r.status_code == 429 and r.json() == {"detail": "rate_limited"}
    assert int(r.headers["retry-after"]) >= 1
    assert len(fake.calls) == 1


def test_budjet_tugasa_429_budget_exceeded() -> None:
    fake = FakeProvider(replies=[Reply(text="bir ikki uch")])
    http = make(fake)
    http.app.state.usage_guard = UsageGuard(Limits(daily_token_budget=1504))
    assert post(http, "/ai/generate", {**BODY, "max_output_tokens": 1500}).status_code == 200
    r = post(http, "/ai/generate", {**BODY, "max_output_tokens": 1500})
    assert r.status_code == 429 and r.json() == {"detail": "budget_exceeded"}


def test_chegara_foydalanuvchi_bo_yicha_alohida() -> None:
    http = make(FakeProvider())
    http.app.state.usage_guard = UsageGuard(Limits(requests_per_minute=1))
    assert post(http, "/ai/generate", user="u-1").status_code == 200
    assert post(http, "/ai/generate", user="u-2").status_code == 200
    assert post(http, "/ai/generate", user="u-1").status_code == 429


def test_xato_javob_budjetni_sarflamaydi() -> None:
    primary = FakeProvider(replies=[Reply(error=ErrorKind.UNAVAILABLE)])
    http = make(primary)
    guard = UsageGuard(Limits(daily_token_budget=100_000))
    http.app.state.usage_guard = guard
    assert post(http, "/ai/generate").status_code == 502
    assert guard._store.spent_on(USER, guard._day()).tokens == 0


def test_narx_berilsa_taxminiy_narx_javobda_taxmin_sifatida_chiqadi() -> None:
    http = make(FakeProvider(replies=[Reply(text="bir ikki")]))
    http.app.state.usage_guard = UsageGuard(Limits(), pricing=Pricing(Decimal("1000000"), Decimal("1000000")))
    body = post(http, "/ai/generate").json()  # kirish 2 so'z + chiqish 2 so'z = 4 token, 1 USD/token (sinov)
    assert Decimal(body["estimated_cost_usd"]) == Decimal(4)


# --- SSE oqimi -------------------------------------------------------------------------------------------


def test_oqim_bolaklar_va_yakuniy_hodisa_beradi() -> None:
    fake = FakeProvider(replies=[Reply(text="bir ikki uch")])
    r = post(make(fake), "/ai/generate/stream")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/event-stream")
    got = events(r.text)
    assert [n for n, _ in got] == ["delta", "delta", "delta", "done"]
    assert "".join(d["text"] for n, d in got if n == "delta") == "bir ikki uch"
    done = got[-1][1]
    assert done["text"] == "bir ikki uch" and done["official"] is False and done["fallback_used"] is False
    assert (done["provider"], done["model"]) == ("fake", "fake-model")


def test_oqimda_zaxira_ishlatilgani_korsatiladi_va_matn_aralashmaydi() -> None:
    primary = FakeProvider(name="asosiy", replies=[Reply(error=ErrorKind.UNAVAILABLE)])
    backup = FakeProvider(name="zaxira", replies=[Reply(text="zaxira matni")])
    got = events(post(make(primary, backup), "/ai/generate/stream").text)
    done = got[-1][1]
    assert done["fallback_used"] is True and done["provider"] == "zaxira"
    assert "".join(d["text"] for n, d in got if n == "delta") == "zaxira matni"


def test_oqim_boshlanishidan_oldin_hamma_provayder_ishlamasa_502() -> None:
    primary = FakeProvider(replies=[Reply(error=ErrorKind.UNAVAILABLE)])
    r = post(make(primary), "/ai/generate/stream")
    assert r.status_code == 502 and r.json() == {"detail": "provider_unavailable"}


def test_oqim_orasida_uzilsa_yakuniy_hodisa_yuborilmaydi_va_zaxiraga_otilmaydi() -> None:
    primary = FakeProvider(
        replies=[Reply(text="bir ikki uch to'rt", error=ErrorKind.UNAVAILABLE, fail_after_chunks=2)]
    )
    backup = FakeProvider(name="zaxira")
    http = make(primary, backup)
    http.app.state.usage_guard = UsageGuard(Limits(daily_token_budget=100_000))
    got = events(post(http, "/ai/generate/stream").text)
    names = [n for n, _ in got]
    assert names == ["delta", "delta", "error"] and "done" not in names
    assert got[-1][1] == {"kind": "stream_interrupted", "official": False}
    assert backup.calls == []
    guard = http.app.state.usage_guard
    assert guard._store.spent_on(USER, guard._day()).tokens == 0


def test_oqimda_chegara_oshsa_oqim_boshlanmaydi() -> None:
    fake = FakeProvider()
    http = make(fake)
    http.app.state.usage_guard = UsageGuard(Limits(requests_per_minute=1))
    assert post(http, "/ai/generate/stream").status_code == 200
    r = post(http, "/ai/generate/stream")
    assert r.status_code == 429 and len(fake.calls) == 1


# --- AI-06b: uzilgan oqim --------------------------------------------------------------------------------


def test_uzilgan_oqim_band_qilingan_budjetni_qaytaradi_lekin_tezlik_hisobda_qoladi() -> None:
    primary = FakeProvider(
        replies=[Reply(text="bir ikki uch", error=ErrorKind.UNAVAILABLE, fail_after_chunks=1)]
    )
    http = make(primary)
    guard = UsageGuard(Limits(daily_token_budget=1000, requests_per_minute=1))
    http.app.state.usage_guard = guard
    got = events(post(http, "/ai/generate/stream", {**BODY, "max_output_tokens": 1000}).text)
    assert got[-1][0] == "error"
    # Band qilingan miqdor qaytarilgan (qisman sarf yozilmaydi — README'dagi cheklov)...
    assert guard._store.reserved_on(USER, guard._day()).tokens == 0
    assert guard._store.spent_on(USER, guard._day()).tokens == 0
    # ...lekin urinish tezlik chegarasida hisoblangan: ikkinchi so'rov rad etiladi.
    assert post(http, "/ai/generate/stream").status_code == 429


def test_muvaffaqiyatli_javobdan_keyin_band_qilingan_qolmaydi() -> None:
    http = make(FakeProvider(replies=[Reply(text="bir ikki")]))
    guard = UsageGuard(Limits(daily_token_budget=100_000))
    http.app.state.usage_guard = guard
    for path in ("/ai/generate", "/ai/generate/stream"):
        assert post(http, path).status_code == 200
    assert guard._store.reserved_on(USER, guard._day()).tokens == 0
    assert guard._store.spent_on(USER, guard._day()).tokens > 0


def test_502_band_qilinganni_qaytaradi() -> None:
    http = make(FakeProvider(replies=[Reply(error=ErrorKind.UNAVAILABLE)]))
    guard = UsageGuard(Limits(daily_token_budget=1000))
    http.app.state.usage_guard = guard
    for path in ("/ai/generate", "/ai/generate/stream"):
        assert post(http, path, {**BODY, "max_output_tokens": 500}).status_code == 502
    assert guard._store.reserved_on(USER, guard._day()).tokens == 0
