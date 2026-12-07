"""Ko'p agentli mentor (`POST /ai/mentor`): soxta provayder bilan, tarmoq va kalit kerak emas.

Soxta provayder javoblari chaqiruv tartibida: yo'naltirish -> mutaxassis -> (maslahatchi) -> audit ->
(tuzatish -> audit)...
"""

from __future__ import annotations

import json
import logging

import pytest
from fastapi.testclient import TestClient

from pilla_ai.config import load_settings
from pilla_ai.gateway import ProviderGateway
from pilla_ai.internal_auth import sign_request
from pilla_ai.limits import Limits, UsageGuard
from pilla_ai.main import create_app
from pilla_ai.mentor.guards import asks_for_grade, extract_json_object, grade_language
from pilla_ai.mentor.orchestrator import IMAGE_NOTE, SAFE_GRADE_TEXT, Mentor, parse_answer, parse_audit
from pilla_ai.mentor.routing import keyword_route
from pilla_ai.mentor.schema import MentorBody
from pilla_ai.mentor.steps import GRADE_REQUEST_NOTE, LEVEL_INSTRUCTIONS
from pilla_ai.providers.base import ErrorKind
from pilla_ai.providers.fake import FakeProvider, Reply
from pilla_ai.tasks import PromptStatus, PromptVersion, TaskKind

SECRET = "sinov-ichki-sir-faqat-test-uchun-0123456789"
USER = "6f1c2a3e-1111-4222-8333-444455556666"
PATH = "/ai/mentor"
QUESTION = "Ot so'z turkumi nima va qanday so'roqlarga javob beradi?"


def j(value: dict) -> str:
    return json.dumps(value, ensure_ascii=False)


def route(*agents: str, sabab: str = "sinov") -> Reply:
    return Reply(text=j({"agentlar": list(agents), "sabab": sabab}))


def answer(text: str, *ids: str, ishonch: str = "manbasiz") -> Reply:
    dalillar = [{"manba_id": i, "izoh": "x"} for i in ids]
    return Reply(text=j({"javob": text, "dalillar": dalillar, "ishonch": ishonch, "rasmiy_emas": True}))


def audit(verdict: str = "qabul", *issues: tuple[str, str]) -> Reply:
    return Reply(text=j({"xulosa": verdict, "muammolar": [{"tur": t, "izoh": i} for t, i in issues]}))


ACCEPT = audit()
REVISE = audit("tuzatish kerak", ("aniqlik", "misol noto'g'ri"))


async def no_sleep(_: float) -> None:
    return None


def make(
    fake: FakeProvider,
    *,
    allow_draft: bool = True,
    extra_env: dict[str, str] | None = None,
    fallback: FakeProvider | None = None,
) -> TestClient:
    env = {"AI_INTERNAL_SECRET": SECRET, "AI_PRIMARY_PROVIDER": "fake", "AI_ALLOW_FAKE_PROVIDER": "true"}
    if allow_draft:
        env["AI_ALLOW_DRAFT_PROMPTS"] = "true"
    app = create_app(load_settings({**env, **(extra_env or {})}))
    app.state.gateway = ProviderGateway(fake, fallback, backoff=lambda _: 0, sleep=no_sleep, max_retries=1)
    return TestClient(app)


def post(http: TestClient, body: dict | None = None):
    raw = json.dumps(body if body is not None else {"question": QUESTION}).encode()
    headers = sign_request(SECRET, method="POST", path=PATH, user_id=USER, body=raw)
    return http.post(PATH, content=raw, headers={**headers, "content-type": "application/json"})


def ask(replies: list[Reply], body: dict | None = None, **kwargs) -> tuple[dict, FakeProvider]:  # type: ignore[no-untyped-def]
    fake = FakeProvider(replies=replies)
    response = post(make(fake, **kwargs), body)
    assert response.status_code == 200, response.text
    return response.json(), fake


# ------------------------------------------------------------------------------------- yo'naltirish


def test_orkestrator_modeli_tanlagan_agent_javob_beradi_va_auditdan_otadi() -> None:
    body, fake = ask(
        [route("linguistics", sabab="so'z turkumi"), answer("Ot predmet nomini bildiradi."), ACCEPT]
    )
    assert body["agents_used"] == ["orchestrator", "linguistics", "auditor"]
    assert body["route"] == {"agents": ["linguistics"], "method": "model", "reason": "so'z turkumi"}
    assert body["answer"] == "Ot predmet nomini bildiradi."
    assert body["audit"]["verdict"] == "accept" and body["audit"]["cycles"] == 0
    assert body["audit"]["resolved"] is True and body["audit"]["needs_human_review"] is False
    assert body["official"] is False and "almashtirmaydi" in body["disclaimer"]
    assert (body["provider"], body["model"], body["fallback_used"]) == ("fake", "fake-model", False)
    assert [s["step"] for s in body["timings"]["steps"]] == ["route", "answer", "audit"]
    assert len(fake.calls) == 3
    # Har agent o'z promptini oladi (tizim ko'rsatmasi), topshiriq — foydalanuvchi xabarida.
    assert "mentor orkestratorisan" in (fake.calls[0].system or "")
    assert "Lingvistik bilimlarni mustahkamlash" in (fake.calls[1].system or "")
    assert "Auditor-agentsan" in (fake.calls[2].system or "")
    assert QUESTION in fake.calls[1].messages[0].content


def test_orkestrator_javobi_oqilmasa_kalit_soz_boyicha_zaxira() -> None:
    question = "Dars rejasi tuzishda qaysi interfaol metodlardan foydalanish mumkin?"
    for bad in (Reply(text="Menimcha, metodika agenti."), route("astrologiya")):
        body, _ = ask(
            [bad, answer("Asosiy javob."), answer("Qo'shimcha fikr."), ACCEPT], {"question": question}
        )
        assert body["route"]["method"] == "keywords"
        assert body["route"]["agents"] == ["lesson_plan", "methodology"]
        assert "zaxira" in body["route"]["reason"]
        assert body["agents_used"] == ["orchestrator", "lesson_plan", "methodology", "auditor"]


def test_ikkinchi_agent_orkestrator_orqali_asosiy_qoralamani_toldiradi() -> None:
    body, fake = ask(
        [route("lesson_plan", "methodology"), answer("Reja qoralamasi."), answer("Klaster usuli."), ACCEPT]
    )
    consult = fake.calls[2].messages[0].content
    assert "Reja qoralamasi." in consult and "Dars rejasi agenti" in consult
    assert body["answer"] == "Reja qoralamasi.\n\nMetodika agenti qo'shimchasi:\nKlaster usuli."
    assert [s["step"] for s in body["timings"]["steps"]] == ["route", "answer", "consult", "audit"]


def test_kalit_soz_topilmasa_metodika_va_ikki_agentdan_oshmaydi() -> None:
    # Jonli sinovdagi savol: dars rejasi asosiy, metodika ikkinchi.
    live = keyword_route(
        "4-sinf ona tili darsi uchun Sifat mavzusida 45 daqiqalik dars rejasi qoralamasini tuzishga yordam "
        "bering: maqsad, bosqichlar va bitta interfaol usul.",
        "x",
    )
    assert live.agents == (TaskKind.LESSON_PLAN, TaskKind.METHODOLOGY)
    assert keyword_route("Salom, qalaysiz?", "x").agents == (TaskKind.METHODOLOGY,)
    many = keyword_route("video dars rejasi test portfolio imlo tadqiqot", "x")
    assert len(many.agents) == 2


# --------------------------------------------------------------------------------- audit va tuzatish


def test_audit_rad_etsa_tuzatiladi_va_ikkinchi_auditdan_otadi() -> None:
    body, fake = ask(
        [route("linguistics"), answer("Eski javob."), REVISE, answer("Tuzatilgan javob."), ACCEPT]
    )
    assert body["answer"] == "Tuzatilgan javob."
    assert body["audit"]["cycles"] == 1 and body["audit"]["verdict"] == "accept"
    assert [h["verdict"] for h in body["audit"]["history"]] == ["revise", "accept"]
    correction = fake.calls[3].messages[0].content
    assert "1-tuzatish" in correction and "misol noto'g'ri" in correction and "Eski javob." in correction


def test_tuzatish_kopi_bilan_ikki_marta_keyin_ogohlantirish_bilan_qaytadi() -> None:
    body, fake = ask(
        [route("linguistics"), answer("1"), REVISE, answer("2"), REVISE, answer("3"), REVISE, answer("4")]
    )
    assert len(fake.calls) == 7  # yo'naltirish, javob, 3 audit, 2 tuzatish — uchinchi tuzatish yo'q
    assert body["answer"] == "3"
    assert body["audit"]["cycles"] == 2 and body["audit"]["verdict"] == "revise"
    assert body["audit"]["resolved"] is False and body["audit"]["needs_human_review"] is True
    assert any("to'liq hal bo'lmadi" in w for w in body["warnings"])
    assert any("misol noto'g'ri" in w for w in body["warnings"])


def test_auditor_javobi_oqilmasa_bir_marta_qayta_soraladi_keyin_inson_korigiga() -> None:
    body, fake = ask([route("linguistics"), answer("Javob."), Reply(text="hammasi yaxshi")])
    assert len(fake.calls) == 4  # audit + bitta qayta so'rov, tuzatish yo'q
    assert [s["step"] for s in body["timings"]["steps"]][-2:] == ["audit", "audit_retry"]
    assert body["audit"]["verdict"] == "unparsed" and body["audit"]["needs_human_review"] is True
    assert any(i["kind"] == "auditor_unparsed" for i in body["audit"]["issues"])


# ------------------------------------------------------------------------------------- manbalar


SOURCES = [{"id": "darslik-5", "title": "Ona tili 5-sinf", "excerpt": "Ot predmetning nomini bildiradi."}]


def test_manba_berilmasa_javob_manbasiz_deb_belgilanadi() -> None:
    body, _ = ask([route("linguistics"), answer("Ot predmet nomini bildiradi."), ACCEPT])
    assert body["grounded"] is False and body["citations"] == []
    assert any("Manba berilmagan" in w for w in body["warnings"])


def test_manba_berilgan_iqtibossiz_javob_tuzatishga_qaytadi() -> None:
    body, fake = ask(
        [
            route("linguistics"),
            answer("Ot predmet nomini bildiradi."),
            ACCEPT,  # auditor qabul qilsa ham, kod tekshiruvi iqtibos yo'qligini ushlaydi
            answer(
                "Ot predmet nomini bildiradi [manba:darslik-5].",
                "darslik-5",
                ishonch="manba bilan tasdiqlangan",
            ),
            ACCEPT,
        ],
        {"question": QUESTION, "sources": SOURCES},
    )
    assert body["audit"]["cycles"] == 1 and body["audit"]["resolved"] is True
    assert body["citations"] == ["darslik-5"] and body["grounded"] is True
    assert body["confidence"] == "manba bilan tasdiqlangan"
    assert "iqtibos" in fake.calls[3].messages[0].content
    assert '<manba id="darslik-5"' in (fake.calls[1].system or "")


def test_berilmagan_manba_id_belgilanadi_va_iqtibossiz_gaplar_korsatiladi() -> None:
    text = (
        "Ot predmet nomini bildiradi [manba:darslik-5]. Otlar kim? nima? qayer? so'roqlariga javob beradi "
        "va gapda ega bo'lib keladi."
    )
    body, _ = ask(
        [route("linguistics"), *[answer(text, "kitob-99"), ACCEPT] * 3],
        {"question": QUESTION, "sources": SOURCES},
    )
    assert body["unknown_citations"] == ["kitob-99"] and body["grounded"] is False
    assert body["audit"]["cycles"] == 2 and body["audit"]["resolved"] is False
    assert len(body["unsourced_claims"]) == 1 and "gapda ega" in body["unsourced_claims"][0]


# ------------------------------------------------------------------------------------- baho


def test_baho_tili_aniqlanadi_rubrika_gaplari_emas() -> None:
    for text in (
        "Baho: 4",
        "Ishingizga 85 ball qo'yaman",
        "Natija 85/100",
        "Bu a'lo bahoga loyiq",
        "Score: 7",
    ):
        assert grade_language(text), text
    for text in (
        "Har to'g'ri javob uchun 1 ball beriladi.",
        "5-sinf o'quvchilari uchun",
        "Baholash mezonlarini o'qituvchi belgilaydi.",
        "Darsning 20% vaqti mashqqa.",
    ):
        assert grade_language(text) == [], text


def test_baho_sorovi_aniqlanadi() -> None:
    assert asks_for_grade("Dars rejamni baholang, necha ball beriladi?")
    assert asks_for_grade("Оцените мою работу")
    assert not asks_for_grade("Baholash usullari haqida gapirib bering")


def test_baho_sorovida_agentga_ogohlantirish_va_baho_javobi_tuzatiladi() -> None:
    body, fake = ask(
        [
            route("portfolio_project"),
            answer("Ishingizga 85 ball qo'yaman."),
            ACCEPT,
            answer("Men baho qo'ymayman. Kuchli tomoni: maqsad aniq."),
            ACCEPT,
        ],
        {"question": "Portfoliomni baholang, necha ball olaman?"},
    )
    assert body["grade_request"] is True and "baho so'ralgan" in body["route"]["reason"]
    assert GRADE_REQUEST_NOTE in fake.calls[1].messages[0].content
    assert body["audit"]["cycles"] == 1 and body["answer"].startswith("Men baho qo'ymayman")
    assert body["grade_guard"] == "clean"
    assert "Baho tili:" in fake.calls[3].messages[0].content


def test_tuzatishdan_keyin_ham_baho_qolsa_javob_xavfsiz_matnga_almashadi() -> None:
    body, fake = ask([route("portfolio_project"), *[answer("Baho: 5"), ACCEPT] * 3])
    assert len(fake.calls) == 7
    assert body["answer"] == SAFE_GRADE_TEXT and body["grade_guard"] == "replaced"
    assert body["official"] is False
    assert "Baho: 5" not in json.dumps(body, ensure_ascii=False).replace("baho/ball", "")


# ------------------------------------------------------------------------------------- daraja va ilovalar


def test_daraja_korsatmani_ozgartiradi() -> None:
    contents = {}
    for level in ("beginner", "advanced"):
        body, fake = ask([route("linguistics"), answer("J."), ACCEPT], {"question": QUESTION, "level": level})
        assert body["level"] == level
        contents[level] = fake.calls[1].messages[0].content
        assert LEVEL_INSTRUCTIONS[level] in contents[level]
    assert contents["beginner"] != contents["advanced"]
    response = post(make(FakeProvider()), {"question": QUESTION, "level": "expert"})
    assert response.status_code == 422


def test_hujjat_matni_ishlatiladi_rasm_esa_qollanmaydi_deb_aytiladi() -> None:
    attachments = [
        {"kind": "document", "name": "reja.docx", "text": "1-bosqich: tashkiliy qism."},
        {"kind": "image", "name": "doska.png", "media_type": "image/png", "data": "iVBORw0KGgoAAAA"},
    ]
    body, fake = ask(
        [route("lesson_plan"), answer("J."), ACCEPT], {"question": QUESTION, "attachments": attachments}
    )
    assert body["attachments"] == [
        {"name": "reja.docx", "kind": "document", "status": "used"},
        {"name": "doska.png", "kind": "image", "status": "unsupported_attachment", "note": IMAGE_NOTE},
    ]
    assert IMAGE_NOTE in body["warnings"]
    assert "1-bosqich: tashkiliy qism." in fake.calls[1].messages[0].content
    for call in fake.calls:  # rasm hech bir chaqiruvga ketmaydi
        assert "iVBORw0KGgo" not in call.messages[0].content and "iVBORw0KGgo" not in (call.system or "")


def test_matnli_ilovada_matn_majburiy() -> None:
    response = post(
        make(FakeProvider()), {"question": QUESTION, "attachments": [{"kind": "text", "name": "a"}]}
    )
    assert response.status_code == 422


# ------------------------------------------------------------------------------------- promptlar


def test_qoralama_promptga_ruxsat_bolmasa_rad_etiladi_va_provayderga_yetmaydi() -> None:
    fake = FakeProvider()
    response = post(make(fake, allow_draft=False))
    assert response.status_code == 503 and response.json() == {"detail": "prompt_not_approved"}
    assert fake.calls == []


def test_qoralama_rejimida_javob_buni_ochiq_aytadi() -> None:
    body, _ = ask([route("linguistics"), answer("J."), ACCEPT])
    assert body["prompt_status"] == "draft" and "tasdiqlanmagan" in body["prompt_note"]
    assert body["prompt_versions"] == {"orchestrator": 2, "linguistics": 2, "auditor": 2}


def test_hamma_prompt_tasdiqlangan_bolsa_prompt_status_approved() -> None:
    fake = FakeProvider(replies=[route("linguistics"), answer("J."), ACCEPT])
    http = make(fake, allow_draft=False)
    registry = http.app.state.prompt_registry  # type: ignore[attr-defined]
    for task in TaskKind:
        registry.add(
            PromptVersion(task, 3, f"tasdiqlangan {task.value}", PromptStatus.APPROVED, approved_by="E")
        )
    body = post(http).json()
    assert body["prompt_status"] == "approved" and body["prompt_note"] is None
    assert fake.calls[1].system == "tasdiqlangan linguistics"


# ------------------------------------------------------------------------------------- xavfsizlik va xatolar


def test_imzosiz_va_notogri_sorov_provayderga_yetmaydi() -> None:
    fake = FakeProvider()
    http = make(fake)
    assert http.post(PATH, json={"question": QUESTION}).status_code == 401
    for extra in ({"grade": 5}, {"official": True}, {"model": "x"}):
        assert post(http, {"question": QUESTION, **extra}).status_code == 422
    assert post(http, {"question": "   "}).status_code == 422
    assert fake.calls == []


def test_provayder_ishlamasa_502_va_ichki_sabab_yoq() -> None:
    fake = FakeProvider(replies=[Reply(error=ErrorKind.UNAVAILABLE)])
    response = post(make(fake))
    assert response.status_code == 502 and response.json() == {"detail": "provider_unavailable"}


def test_orta_qadamda_uzilsa_sarflangan_tokenlar_budjetga_yoziladi() -> None:
    fake = FakeProvider(replies=[route("linguistics"), Reply(error=ErrorKind.UNAVAILABLE)])
    http = make(fake)
    guard = UsageGuard(Limits(None, 1_000_000, None))
    http.app.state.usage_guard = guard  # type: ignore[attr-defined]
    assert post(http).status_code == 502
    store = guard._store  # type: ignore[attr-defined]
    day = guard._day()  # type: ignore[attr-defined]
    assert store.spent_on(USER, day).tokens > 0  # yo'naltirish qadami sarflandi
    assert store.reserved_on(USER, day).tokens == 0  # band qilingan qoldiq qaytarildi


def test_zaxira_provayder_ishlatilsa_korsatiladi() -> None:
    primary = FakeProvider(name="asosiy", replies=[Reply(error=ErrorKind.UNAVAILABLE)])
    backup = FakeProvider(name="zaxira", replies=[route("linguistics"), answer("J."), ACCEPT])
    response = post(make(primary, fallback=backup))
    body = response.json()
    assert body["fallback_used"] is True and body["provider"] == "zaxira"


def test_tezlik_chegarasi() -> None:
    fake = FakeProvider(replies=[route("linguistics"), answer("J."), ACCEPT])
    http = make(fake, extra_env={"AI_RATE_LIMIT_PER_MINUTE": "1"})
    assert post(http).status_code == 200
    assert post(http).status_code == 429


def test_jurnalda_har_qadam_bor_foydalanuvchi_matni_yoq(caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.INFO, logger="pilla_ai.mentor")
    secret_question = "MAXFIY-SAVOL-MATNI ot nima?"
    ask(
        [route("linguistics"), answer("MAXFIY-JAVOB"), REVISE, answer("J2"), ACCEPT],
        {"question": secret_question},
    )
    text = caplog.text
    for step in ("step=route", "step=answer", "step=audit", "step=correct", "method=model", "verdict=revise"):
        assert step in text, step
    assert "MAXFIY" not in text


# ------------------------------------------------------------------------------------- tahlil


def test_json_kod_bloki_va_kesilgan_javob_oqiladi() -> None:
    assert extract_json_object('Mana:\n```json\n{"a": 1}\n```') == {"a": 1}
    assert extract_json_object("javob yo'q") is None
    # Jonli sinovda kuzatilgan: model oxirgi "}" ni tushirib qoldiradi — faqat yopuvchi belgi qo'shiladi.
    unclosed = '{"agentlar": ["linguistics"], "sabab": "so\'z turkumi"'
    assert extract_json_object(unclosed) == {"agentlar": ["linguistics"], "sabab": "so'z turkumi"}
    assert parse_answer('{"javob": "Ot \\"predmet\\" nomi').text == 'Ot "predmet" nomi'
    # Tuzatib bo'lmaydigan darajada kesilgan JSON: hech bo'lmasa "javob" qismi olinadi.
    cut = parse_answer('{"javob": "Ot nomi", "dalillar": [{"manba_id": "a", "iz')
    assert cut.text == "Ot nomi" and cut.parsed is False
    structured = parse_answer(j({"javob": {"maqsad": "M", "bosqichlar": ["a", "b"]}, "dalillar": ["yo'q"]}))
    assert structured.text == "maqsad: M\nbosqichlar: - a\n- b" and structured.evidence == ()


def test_auditor_xulosalari_xaritalanadi() -> None:
    assert parse_audit(j({"xulosa": "Qabul", "muammolar": []}))[0] == "accept"
    verdict, issues = parse_audit(j({"xulosa": "rad", "muammolar": [{"tur": "baho", "izoh": "ball bor"}]}))
    assert verdict == "reject" and issues[0].kind == "grading" and issues[0].blocking
    assert parse_audit(j({"xulosa": "bilmadim"}))[0] == "unparsed"


def test_manbasiz_sorovda_iqtibos_soralmaydi_va_auditor_tuzatib_bolmaydiganini_talab_qilmaydi() -> None:
    # Jonli sinov (1-urinish): manba yo'q bo'lsa model "[manba:<id>]" namunasini ko'chirdi, Auditor esa
    # "manba berilmagan" ogohlantirishi uchun cheksiz tuzatish so'radi.
    _, fake = ask([route("linguistics"), answer("J."), ACCEPT])
    specialist, auditor = fake.calls[1].messages[0].content, fake.calls[2].messages[0].content
    assert "MANBA BERILMAGAN" in specialist and "[manba:...] belgisini umuman qo'yma" in specialist
    assert "MANBA BERILMAGAN" in auditor and "Manba berilmagan: javobdagi" not in auditor
    _, fake = ask(
        [route("linguistics"), answer("J [manba:darslik-5]."), ACCEPT],
        {"question": QUESTION, "sources": SOURCES},
    )
    assert "MANBALAR ro'yxatidagi id'lar" in fake.calls[1].messages[0].content


def test_manba_berilmaganda_faqat_manbasiz_izohi_tuzatish_tsiklini_boshlamaydi() -> None:
    unsourced = audit("tuzatish kerak", ("manbasiz", "faktlar manbadan emas"))
    body, fake = ask([route("linguistics"), answer("Ot predmet nomini bildiradi."), unsourced])
    assert len(fake.calls) == 3 and body["audit"]["cycles"] == 0
    assert body["answer"] == "Ot predmet nomini bildiradi."
    assert body["audit"]["verdict"] == "revise" and body["audit"]["needs_human_review"] is True
    assert any("faktlar manbadan emas" in w for w in body["warnings"])
    # Manba berilgan bo'lsa esa xuddi shu izoh tuzatishga yuboradi.
    cited = answer("Ot predmet nomini bildiradi [manba:darslik-5].", "darslik-5")
    _, fake = ask(
        [route("linguistics"), cited, unsourced, cited, ACCEPT], {"question": QUESTION, "sources": SOURCES}
    )
    assert [c.messages[0].content.startswith("DARAJA") for c in fake.calls[3:4]] == [True]
    assert "faktlar manbadan emas" in fake.calls[3].messages[0].content


def test_buzilgan_auditor_jsonidan_xulosa_ajratiladi() -> None:
    raw = '{"xulosa": "tuzatish kerak", "muammolar": [{"tur": "aniqlik", "izoh": "u "noto\'g\'ri" dedi"}]}'
    verdict, issues = parse_audit(raw)
    assert verdict == "revise" and issues and issues[0].kind == "accuracy"


def test_auditor_qayta_sorovda_javob_bersa_xulosa_olinadi() -> None:
    body, _ = ask([route("linguistics"), answer("Javob."), Reply(text="hammasi yaxshi"), ACCEPT])
    assert body["audit"]["verdict"] == "accept" and body["audit"]["resolved"] is True


def test_bosh_joyli_iqtibos_belgisi_ham_taniladi() -> None:
    from pilla_ai.sources import Source, check_citations

    check = check_citations("Fakt [manba: m1].", [Source(id="m1", title="t", excerpt="e")])
    assert check.citations == ("m1",) and check.grounded is True


def test_satr_ichida_haqiqiy_yangi_qator_bolsa_ham_javob_oqiladi() -> None:
    # Jonli sinov (5-urinish): javob foydalanuvchiga xom JSON bo'lib chiqqan.
    raw = '{\n  "javob": "1-qator.\n\n**Reja**\n- bosqich",\n  "dalillar": [],\n  "ishonch": "manbasiz"\n}'
    parsed = parse_answer(raw)
    assert parsed.parsed is True and parsed.text == "1-qator.\n\n**Reja**\n- bosqich"
    assert parsed.confidence == "manbasiz"


# ------------------------------------------------------------------------------- xavfsizlik tuzatishlari


def test_shaxsiy_malumot_hamma_foydalanuvchi_maydonidan_olib_tashlanadi() -> None:
    """Savol, ilova nomi va matni, manba sarlavhasi va parchasi — hech biri modelga asl holida bormaydi."""
    email = "madina.qodirova@example.com"
    body = {
        "question": f"{QUESTION} Javobni {email} ga ham yozing.",
        "known_names": ["Madina Qodirova"],
        "attachments": [
            {"kind": "text", "name": f"Madina Qodirova {email}.txt", "text": "Insho: Madina Qodirova"}
        ],
        "sources": [
            {"id": "s1", "title": f"Madina Qodirova ({email}) konspekti", "excerpt": "Ot — predmet nomi."}
        ],
    }
    result, fake = ask(
        [route("linguistics"), answer("Ot predmet nomini bildiradi [s1].", "s1"), ACCEPT],
        body,
        extra_env={"AI_PII_SCRUB_ENABLED": "true"},
    )
    sent = "\n".join((call.system or "") + "\n" + call.messages[0].content for call in fake.calls)
    assert email not in sent and "Madina" not in sent and "Qodirova" not in sent
    assert "⟦NAME_1⟧" in sent and "⟦EMAIL_1⟧" in sent
    assert result["pii_scrub"] == "enabled"


def test_budjet_katta_ilovaning_kirish_tokenlarini_ham_band_qiladi() -> None:
    """Kichik chiqish chegarasi bilan katta ilova yuborib budjetni chetlab o'tib bo'lmaydi: har qadam ilovani
    qayta yuboradi, band qilish buni hisobga oladi."""
    big = {
        "question": QUESTION,
        "max_output_tokens": 16,
        "attachments": [{"kind": "text", "name": f"ilova{i}.txt", "text": "so'z " * 4_000} for i in range(5)],
    }
    small = {"question": QUESTION, "max_output_tokens": 16}

    def reserve(body: dict) -> int:
        app = make(FakeProvider(replies=[])).app
        runner = Mentor(app.state.gateway, app.state.prompt_registry, allow_draft=True, request_id="t")  # type: ignore[attr-defined]
        return runner.reserve_tokens(MentorBody.model_validate(body), runner.resolve_prompts())

    big_reserved, small_reserved = reserve(big), reserve(small)
    # 100 000 belgi ilova, ~11 qadam: kamida yuz minglab token band qilinadi.
    assert big_reserved > small_reserved + 500_000

    # Kunlik token budjeti bunday so'rovni provayderga yetmasdan rad etadi.
    fake = FakeProvider(replies=[route("linguistics"), answer("J."), ACCEPT])
    http = make(fake, extra_env={"AI_DAILY_TOKEN_BUDGET": "200000"})
    response = post(http, big)
    assert response.status_code == 429 and response.json() == {"detail": "budget_exceeded"}
    assert fake.calls == []
    assert post(http, small).status_code == 200


# ------------------------------------------------------------------------------------- kunlik kvota


def test_mentor_har_bir_provayder_chaqiruvini_kunlik_kvotaga_yozadi() -> None:
    from datetime import UTC, datetime

    from pilla_ai.limits import CallCounter, pacific_day

    fake = FakeProvider(replies=[route("linguistics"), answer("Ot predmet nomini bildiradi."), ACCEPT])
    http = make(fake, extra_env={"AI_GLOBAL_DAILY_REQUESTS": "100"})
    app = http.app
    app.state.gateway = ProviderGateway(fake, log=CallCounter(), backoff=lambda _: 0, sleep=no_sleep)
    assert post(http).status_code == 200
    day, _ = pacific_day(datetime.now(UTC).timestamp())
    # Bitta savol — uchta chaqiruv (yo'naltirish, javob, audit): kvotadan 1 emas, 3 ta yeydi.
    assert app.state.usage_guard._store.requests_on("*", day) == len(fake.calls) == 3
