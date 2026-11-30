"""Shaxsiy ma'lumotni olib tashlash yordamchisi (AI-05): standart o'chiq."""

from __future__ import annotations

import json

import pytest
from fastapi.testclient import TestClient

from pilla_ai.config import load_settings
from pilla_ai.gateway import ProviderGateway
from pilla_ai.internal_auth import sign_request
from pilla_ai.main import create_app
from pilla_ai.pii import Scrubbed, StreamRestorer, scrub_request, scrub_text
from pilla_ai.providers.base import ChatMessage, GenerateRequest
from pilla_ai.providers.fake import FakeProvider, Reply

SECRET = "sinov-ichki-sir-faqat-test-uchun-0123456789"
USER = "6f1c2a3e-1111-4222-8333-444455556666"
TEXT = "Menga ali@example.com yoki +998 90 123-45-67 ga yozing, passport AB1234567, ismim Aliyev Vali."


def test_topiladigan_turlar_almashtiriladi_va_qaytariladi() -> None:
    state = Scrubbed()
    out = scrub_text(TEXT, state, names=("Aliyev Vali",))
    for original in ("ali@example.com", "+998 90 123-45-67", "AB1234567", "Aliyev Vali"):
        assert original not in out
    assert state.restore(out) == TEXT


def test_bir_xil_qiymat_bir_xil_belgi_oladi() -> None:
    state = Scrubbed()
    out = scrub_text("a@b.uz va yana a@b.uz", state)
    assert out.count("⟦EMAIL_1⟧") == 2 and len(state.mapping) == 1


def test_qisqa_raqamlar_va_oddiy_matn_tegilmaydi() -> None:
    state = Scrubbed()
    text = "2024-yil, 5-sinf, 30 ta o'quvchi, 12345678 emas"
    assert scrub_text(text, state) == text and not state.mapping


def test_ism_registrga_befarq_va_uzunrogi_oldin() -> None:
    state = Scrubbed()
    out = scrub_text("vali aliyev va Vali", state, names=("Vali", "Vali Aliyev"))
    assert out == "⟦NAME_1⟧ va ⟦NAME_2⟧"
    assert state.restore(out) == "vali aliyev va Vali"


def test_topilmaydigan_narsa_haqida_halol_cheklov() -> None:
    # Ko'rsatilmagan ism topilmaydi: bu yordamchi to'liq anonimlashtirish emas (modul hujjatida yozilgan).
    state = Scrubbed()
    assert scrub_text("Yozgan: Karimov Anvar", state) == "Yozgan: Karimov Anvar"


def test_scrub_request_xabar_va_system_ni_almashtiradi_asl_ozgarmaydi() -> None:
    req = GenerateRequest(messages=(ChatMessage(role="user", content=TEXT),), system="Tel: +998901234567")
    new, state = scrub_request(req)
    assert "ali@example.com" not in new.messages[0].content and "+998901234567" not in (new.system or "")
    assert req.messages[0].content == TEXT  # asl o'zgarmagan
    assert state.restore(new.messages[0].content).startswith("Menga ali@example.com")


@pytest.mark.parametrize("split_at", range(1, 12))
def test_oqimda_belgi_istalgan_joyidan_bolinsa_ham_togri_qaytariladi(split_at: int) -> None:
    state = Scrubbed()
    token = state.token_for("EMAIL", "ali@example.com")
    full = f"Salom {token} xayr"
    pos = full.index(token) + split_at % len(token)
    restorer = StreamRestorer(state)
    out = restorer.feed(full[:pos]) + restorer.feed(full[pos:]) + restorer.flush()
    assert out == "Salom ali@example.com xayr"


def test_oqimda_tugallanmagan_belgi_oxirida_oz_holicha_chiqadi() -> None:
    restorer = StreamRestorer(Scrubbed())
    assert restorer.feed("matn ⟦EMA") == "matn " and restorer.flush() == "⟦EMA"


# --- manzil bilan ---------------------------------------------------------------------------------------


def make(env: dict[str, str], reply: str) -> tuple[TestClient, FakeProvider]:
    app = create_app(load_settings({"AI_INTERNAL_SECRET": SECRET, **env}))
    fake = FakeProvider(replies=[Reply(text=reply)])

    async def no_sleep(_: float) -> None:
        return None

    app.state.gateway = ProviderGateway(fake, backoff=lambda _: 0, sleep=no_sleep)
    return TestClient(app), fake


def post(http: TestClient, path: str, body: dict):
    raw = json.dumps(body).encode()
    headers = sign_request(SECRET, method="POST", path=path, user_id=USER, body=raw)
    return http.post(path, content=raw, headers={**headers, "content-type": "application/json"})


BODY = {"messages": [{"role": "user", "content": TEXT}], "known_names": ["Aliyev Vali"]}


def test_standart_holatda_ochiq_emas_matn_ozgarmaydi() -> None:
    http, fake = make({}, "javob")
    r = post(http, "/ai/generate", BODY)
    assert r.json()["pii_scrub"] == "disabled"
    assert fake.calls[0].messages[0].content == TEXT


def test_yoqilganda_provayderga_shaxsiy_malumot_bormaydi_javobda_qaytariladi() -> None:
    http, fake = make({"AI_PII_SCRUB_ENABLED": "true"}, "yozaman: ⟦EMAIL_1⟧")
    r = post(http, "/ai/generate", BODY)
    sent = fake.calls[0].messages[0].content
    for original in ("ali@example.com", "+998 90 123-45-67", "AB1234567", "Aliyev Vali"):
        assert original not in sent
    body = r.json()
    assert body["text"] == "yozaman: ali@example.com" and body["pii_scrub"] == "enabled"


def test_yoqilganda_oqimda_ham_ishlaydi() -> None:
    http, fake = make({"AI_PII_SCRUB_ENABLED": "true"}, "yozaman: ⟦EMAIL_1⟧ ok")
    r = post(http, "/ai/generate/stream", BODY)
    texts = []
    for block in r.text.strip().split("\n\n"):
        name, data = block.split("\n")
        if name == "event: delta":
            texts.append(json.loads(data.removeprefix("data: "))["text"])
    assert "".join(texts) == "yozaman: ali@example.com ok"
    assert "ali@example.com" not in fake.calls[0].messages[0].content
