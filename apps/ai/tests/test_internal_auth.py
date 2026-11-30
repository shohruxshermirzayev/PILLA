"""Ichki autentifikatsiya: Next.js serveri ↔ AI xizmati."""

from __future__ import annotations

import json

import pytest
from fastapi import Depends
from fastapi.testclient import TestClient

from pilla_ai.config import SettingsError, load_settings
from pilla_ai.internal_auth import (
    HEADER_NONCE,
    HEADER_SIGNATURE,
    HEADER_TIMESTAMP,
    HEADER_USER,
    MAX_SKEW_SECONDS,
    Caller,
    NonceStore,
    sign_request,
)
from pilla_ai.main import create_app

SECRET = "sinov-ichki-sir-faqat-test-uchun-0123456789"
USER = "6f1c2a3e-1111-4222-8333-444455556666"
NOW = 1_800_000_000


def make_client(secret: str | None = SECRET, now: list[float] | None = None) -> TestClient:
    env = {"AI_INTERNAL_SECRET": secret} if secret else {}
    app = create_app(load_settings(env))
    if now is not None:
        from pilla_ai.internal_auth import make_dependency

        app.state.require_caller = make_dependency(secret, clock=lambda: now[0])
    require = app.state.require_caller

    @app.post("/ai/_probe")
    async def probe(caller: Caller = Depends(require)) -> dict:  # noqa: B008
        return {"user": caller.user_id}

    return TestClient(app)


def signed(body: bytes = b"{}", **kw: object) -> dict[str, str]:
    args = {"method": "POST", "path": "/ai/_probe", "user_id": USER, "body": body, "timestamp": NOW}
    args.update(kw)
    return sign_request(SECRET, **args)  # type: ignore[arg-type]


def test_togri_imzolangan_sorov_otadi_va_foydalanuvchi_imzodan_olinadi() -> None:
    http = make_client(now=[NOW])
    body = json.dumps({"a": 1}).encode()
    r = http.post("/ai/_probe", content=body, headers=signed(body))
    assert r.status_code == 200 and r.json() == {"user": USER}


@pytest.mark.parametrize("missing", [HEADER_TIMESTAMP, HEADER_NONCE, HEADER_USER, HEADER_SIGNATURE])
def test_sarlavha_yetishmasa_rad_etiladi(missing: str) -> None:
    headers = signed()
    del headers[missing]
    assert make_client(now=[NOW]).post("/ai/_probe", content=b"{}", headers=headers).status_code == 401


def test_imzosiz_sorov_rad_etiladi() -> None:
    assert make_client().post("/ai/_probe", content=b"{}").status_code == 401


def test_boshqa_sir_bilan_imzolangan_sorov_rad_etiladi() -> None:
    headers = sign_request(
        "boshqa-sir-boshqa-sir-boshqa-sir-0000",
        method="POST",
        path="/ai/_probe",
        user_id=USER,
        body=b"{}",
        timestamp=NOW,
    )
    assert make_client(now=[NOW]).post("/ai/_probe", content=b"{}", headers=headers).status_code == 401


def test_tana_ozgartirilsa_rad_etiladi() -> None:
    http = make_client(now=[NOW])
    assert http.post("/ai/_probe", content=b'{"x":2}', headers=signed(b'{"x":1}')).status_code == 401


def test_foydalanuvchi_almashtirilsa_rad_etiladi() -> None:
    headers = signed()
    headers[HEADER_USER] = "boshqa-foydalanuvchi"
    assert make_client(now=[NOW]).post("/ai/_probe", content=b"{}", headers=headers).status_code == 401


def test_imzo_boshqa_manzil_yoki_usulga_otmaydi() -> None:
    http = make_client(now=[NOW])
    assert http.post("/ai/_probe", content=b"{}", headers=signed(path="/ai/boshqa")).status_code == 401
    assert http.post("/ai/_probe", content=b"{}", headers=signed(method="PUT")).status_code == 401


def test_soraw_satri_imzoga_kiradi() -> None:
    http = make_client(now=[NOW])
    headers = signed(query="a=1")
    assert http.post("/ai/_probe?a=2", content=b"{}", headers=headers).status_code == 401
    assert (
        http.post("/ai/_probe?a=1", content=b"{}", headers=signed(query="a=1", nonce="B" * 24)).status_code
        == 200
    )


def test_takroriy_sorov_rad_etiladi() -> None:
    http = make_client(now=[NOW])
    headers = signed()
    assert http.post("/ai/_probe", content=b"{}", headers=headers).status_code == 200
    assert http.post("/ai/_probe", content=b"{}", headers=headers).status_code == 401


def test_notogri_imzo_nonce_ni_yoqib_yubormaydi() -> None:
    http = make_client(now=[NOW])
    good = signed()
    bad = dict(good, **{HEADER_SIGNATURE: "0" * 64})
    assert http.post("/ai/_probe", content=b"{}", headers=bad).status_code == 401
    assert http.post("/ai/_probe", content=b"{}", headers=good).status_code == 200


@pytest.mark.parametrize("shift", [-(MAX_SKEW_SECONDS + 1), MAX_SKEW_SECONDS + 1])
def test_eskirgan_yoki_kelajakdagi_vaqt_rad_etiladi(shift: int) -> None:
    http = make_client(now=[NOW])
    assert http.post("/ai/_probe", content=b"{}", headers=signed(timestamp=NOW + shift)).status_code == 401


def test_nonce_vaqt_otgach_yana_ishlatilishi_mumkin_lekin_eski_imzo_baribir_rad() -> None:
    now = [float(NOW)]
    store = NonceStore(120, clock=lambda: now[0])
    assert store.claim("a" * 20) is True
    assert store.claim("a" * 20) is False
    now[0] += 121
    assert store.claim("a" * 20) is True


def test_sir_berilmasa_himoyalangan_manzil_yopiq() -> None:
    http = make_client(secret=None)
    assert http.post("/ai/_probe", content=b"{}", headers=signed()).status_code == 503


def test_rad_javobida_sabab_va_sir_yoq() -> None:
    r = make_client(now=[NOW]).post("/ai/_probe", content=b"{}", headers=signed(timestamp=NOW - 999))
    assert r.json() == {"detail": "unauthorized"}
    assert SECRET not in r.text


def test_qisqa_sir_bilan_xizmat_ishga_tushmaydi() -> None:
    with pytest.raises(SettingsError) as info:
        load_settings({"AI_INTERNAL_SECRET": "qisqa"})
    assert info.value.variables == ["AI_INTERNAL_SECRET"]
    assert "qisqa" not in str(info.value)


def test_salomatlik_manzili_imzosiz_ochiq_va_sirni_chiqarmaydi() -> None:
    http = make_client()
    r = http.get("/ai/health")
    assert r.status_code == 200 and r.json()["internal_auth"] == "configured"
    assert SECRET not in r.text


def test_sinov_vektori_hujjatdagi_bilan_mos() -> None:
    headers = sign_request(
        SECRET,
        method="POST",
        path="/ai/_probe",
        user_id=USER,
        body=b"{}",
        timestamp=NOW,
        nonce="A" * 24,
    )
    assert headers[HEADER_SIGNATURE] == "7fda9b13c327c2142f1657a9565591d6c91dc4928f3bbdcb2a8dd683e150f9c2"


# --- tana hajmi (AI-06a) ---------------------------------------------------------------------------------


def make_small(limit: int) -> TestClient:
    app = create_app(load_settings({"AI_INTERNAL_SECRET": SECRET, "AI_MAX_BODY_BYTES": str(limit)}))

    @app.post("/ai/_probe")
    async def probe(caller: Caller = Depends(app.state.require_caller)) -> dict:  # noqa: B008
        return {"user": caller.user_id}

    return TestClient(app)


def test_chegaradagi_tana_otadi_oshgani_413() -> None:
    http = make_small(100)
    ok = b"x" * 100
    assert (
        http.post(
            "/ai/_probe",
            content=ok,
            headers=sign_request(SECRET, method="POST", path="/ai/_probe", user_id=USER, body=ok),
        ).status_code
        == 200
    )
    big = b"x" * 101
    r = http.post(
        "/ai/_probe",
        content=big,
        headers=sign_request(SECRET, method="POST", path="/ai/_probe", user_id=USER, body=big),
    )
    assert r.status_code == 413 and r.json() == {"detail": "body_too_large"}


def test_content_length_yolgon_bolsa_ham_haqiqiy_baytlar_sanaladi() -> None:
    http = make_small(100)
    big = b"x" * 500

    def chunks():  # Content-Length yo'q (chunked): faqat haqiqiy baytlar bo'yicha chegara ishlaydi
        for i in range(0, len(big), 50):
            yield big[i : i + 50]

    headers = sign_request(SECRET, method="POST", path="/ai/_probe", user_id=USER, body=big)
    assert http.post("/ai/_probe", content=chunks(), headers=headers).status_code == 413


def test_katta_tana_imzo_hisoblanmasdan_rad_etiladi(monkeypatch: pytest.MonkeyPatch) -> None:
    import pilla_ai.internal_auth as module

    http = make_small(10)
    big = b"x" * 11
    headers = sign_request(SECRET, method="POST", path="/ai/_probe", user_id=USER, body=big)
    calls: list[int] = []
    original = module.canonical_string
    monkeypatch.setattr(module, "canonical_string", lambda **kw: calls.append(1) or original(**kw))
    assert http.post("/ai/_probe", content=big, headers=headers).status_code == 413
    assert calls == []


def test_imzosiz_sorov_401_katta_tana_413() -> None:
    http = make_small(10)
    assert http.post("/ai/_probe", content=b"x" * 5).status_code == 401
    assert http.post("/ai/_probe", content=b"x" * 11).status_code == 413


def test_notogri_chegara_sozlamasi_rad_etiladi() -> None:
    with pytest.raises(SettingsError):
        load_settings({"AI_MAX_BODY_BYTES": "0"})
