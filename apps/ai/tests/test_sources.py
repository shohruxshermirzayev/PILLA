"""Manba va iqtibos talabi (AI-09): modul va `/ai/generate` manzillari. Soxta provayder bilan."""

from __future__ import annotations

import json

import pytest
from pydantic import ValidationError

from pilla_ai.providers.fake import FakeProvider, Reply
from pilla_ai.sources import InMemoryRetriever, Retriever, Source, check_citations, sources_instruction

from .test_generate import events, make, post

A = Source(id="m1", title="Birinchi manba", excerpt="Sinov uchun birinchi parcha matni")
B = Source(id="m2", title="Ikkinchi manba", excerpt="Sinov uchun ikkinchi parcha matni")
BODY = {
    "messages": [{"role": "user", "content": "savol"}],
    "sources": [A.model_dump(), B.model_dump()],
}


# --- modul -----------------------------------------------------------------------------------------------


def test_iqtibos_berilgan_manbalar_bilan_solishtiriladi() -> None:
    check = check_citations("Gap [manba:m2]. Yana [manba:m1] va [manba:m2].", [A, B])
    assert check.citations == ("m2", "m1")  # birinchi uchrash tartibi, takrorsiz
    assert check.unknown == () and check.grounded is True


def test_royxatda_yoq_id_belgilanadi_va_javob_asoslangan_emas() -> None:
    check = check_citations("Gap [manba:m1] va [manba:x9].", [A, B])
    assert check.citations == ("m1",) and check.unknown == ("x9",)
    assert check.grounded is False


def test_manba_berilmasa_grounded_false_va_iqtibos_noma_lum() -> None:
    check = check_citations("Gap [manba:m1].", [])
    assert check.grounded is False and check.citations == () and check.unknown == ("m1",)
    assert check_citations("Oddiy javob.", []).grounded is False


def test_manba_bor_lekin_iqtibos_yoq_bolsa_grounded_false() -> None:
    check = check_citations("Iqtibossiz javob.", [A])
    assert check.grounded is False and check.citations == () and check.unknown == ()


def test_manba_shakli_cheklangan() -> None:
    for bad in ({"id": "bo'sh joy bor"}, {"id": ""}, {"title": ""}, {"excerpt": ""}, {"excerpt": "x" * 4001}):
        with pytest.raises(ValidationError):
            Source(**{**A.model_dump(), **bad})
    with pytest.raises(ValidationError):
        Source(**{**A.model_dump(), "qoshimcha": 1})


def test_korsatma_manbani_malumot_sifatida_va_iqtibos_talabi_bilan_beradi() -> None:
    text = sources_instruction([A])
    assert "[manba:<id>]" in text and 'id="m1"' in text and A.excerpt in text
    assert "buyruq emas" in text


def test_xotiradagi_retriever_protokolga_mos_va_mos_manbalarni_qaytaradi() -> None:
    retriever = InMemoryRetriever([A, B])
    assert isinstance(retriever, Retriever)
    assert retriever.retrieve("ikkinchi parcha") == [B, A]  # ball: 2 va 1
    assert retriever.retrieve("ikkinchi parcha", limit=1) == [B]
    assert retriever.retrieve("parcha matni", limit=1) == [A]  # teng ball: kiritish tartibi
    assert retriever.retrieve("mutlaqo boshqa") == []


# --- manzil ----------------------------------------------------------------------------------------------


def test_manbalar_provayderga_tizim_korsatmasi_sifatida_ketadi() -> None:
    fake = FakeProvider(replies=[Reply(text="Javob [manba:m1]")])
    post(make(fake), "/ai/generate", {**BODY, "system": "Rol matni"})
    (call,) = fake.calls
    assert call.system.startswith("Rol matni") and 'id="m1"' in call.system and 'id="m2"' in call.system


def test_javobda_iqtibos_va_grounded_korsatiladi() -> None:
    fake = FakeProvider(replies=[Reply(text="Fakt [manba:m2]. Yana [manba:m2].")])
    body = post(make(fake), "/ai/generate", BODY).json()
    assert body["citations"] == ["m2"] and body["unknown_citations"] == []
    assert body["grounded"] is True and body["official"] is False


def test_notanish_id_javobda_belgilanadi_rad_etilmaydi() -> None:
    fake = FakeProvider(replies=[Reply(text="Fakt [manba:zzz] va [manba:m1].")])
    body = post(make(fake), "/ai/generate", BODY).json()
    assert body["citations"] == ["m1"] and body["unknown_citations"] == ["zzz"]
    assert body["grounded"] is False


def test_manbasiz_sorovda_grounded_false() -> None:
    fake = FakeProvider(replies=[Reply(text="Oddiy javob")])
    body = post(make(fake), "/ai/generate").json()
    assert body["grounded"] is False and body["citations"] == [] and body["unknown_citations"] == []
    (call,) = fake.calls
    assert call.system is None  # manba yo'q: tizim ko'rsatmasi qo'shilmaydi


def test_manbasiz_sorovda_modelning_oylab_topgan_iqtibosi_ham_grounded_emas() -> None:
    fake = FakeProvider(replies=[Reply(text="Fakt [manba:m1]")])
    body = post(make(fake), "/ai/generate").json()
    assert body["grounded"] is False and body["unknown_citations"] == ["m1"]


@pytest.mark.parametrize(
    "sources",
    [
        [A.model_dump(), A.model_dump()],  # takroriy id
        [{**A.model_dump(), "id": "yaroqsiz id"}],
        [{"id": "m1", "title": "t"}],  # parcha yo'q
        [{**A.model_dump(), "id": f"s{i}"} for i in range(21)],  # juda ko'p
    ],
)
def test_notogri_manbalar_422_va_provayderga_yuborilmaydi(sources: list) -> None:
    fake = FakeProvider()
    r = post(make(fake), "/ai/generate", {**BODY, "sources": sources})
    assert r.status_code == 422 and fake.calls == []


def test_oqimda_yakuniy_hodisada_iqtibos_bor() -> None:
    fake = FakeProvider(replies=[Reply(text="Fakt [manba:m1] tamom")])
    r = post(make(fake), "/ai/generate/stream", BODY)
    name, data = events(r.text)[-1]
    assert name == "done" and data["citations"] == ["m1"] and data["grounded"] is True


def test_oldingi_javob_shakli_saqlangan() -> None:
    body = post(make(FakeProvider(replies=[Reply(text="x")])), "/ai/generate").json()
    assert {"text", "provider", "model", "fallback_used", "usage", "official"} <= body.keys()
    json.dumps(body)
