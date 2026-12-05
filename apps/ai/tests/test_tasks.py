"""Vazifalar va promptlar ro'yxati (AI-04)."""

from __future__ import annotations

import pytest

from pilla_ai.tasks import (
    PLACEHOLDER_TEXT,
    REVIEWERS,
    PromptNotApproved,
    PromptRegistry,
    PromptStatus,
    PromptVersion,
    PromptVersionError,
    TaskKind,
    default_registry,
)


def test_vazifa_turlari_arxitekturadagi_toqqiz_agentga_mos() -> None:
    # Arxitektura §1: orkestrator, 7 mutaxassis va Auditor.
    assert {t.value for t in TaskKind} == {
        "linguistics",
        "methodology",
        "lesson_plan",
        "test_exam",
        "video_analysis",
        "research",
        "portfolio_project",
        "auditor",
        "orchestrator",
    }


def test_standart_royxatda_har_vazifada_joy_egallovchi_va_qoralama_bor() -> None:
    registry = default_registry()
    for task in TaskKind:
        placeholder, draft = registry.versions(task)
        assert placeholder.version == 1 and placeholder.status is PromptStatus.PLACEHOLDER
        assert placeholder.text == PLACEHOLDER_TEXT
        assert draft.version == 2 and draft.status is PromptStatus.DRAFT and draft.text != PLACEHOLDER_TEXT


def test_joy_egallovchi_va_qoralama_ishchi_chaqiruvda_ishlatilmaydi() -> None:
    registry = default_registry()
    for task in TaskKind:
        with pytest.raises(PromptNotApproved):
            registry.latest_approved(task)


def test_tasdiqlangan_versiya_qoshilgach_oxirgisi_olinadi_eskilari_saqlanadi() -> None:
    registry = default_registry()
    registry.add(PromptVersion(TaskKind.AUDITOR, 3, "matn-A", PromptStatus.APPROVED, approved_by="Expert"))
    registry.add(PromptVersion(TaskKind.AUDITOR, 4, "matn-B", PromptStatus.APPROVED, approved_by="Expert"))
    assert registry.latest_approved(TaskKind.AUDITOR).text == "matn-B"
    assert registry.get(TaskKind.AUDITOR, 3).text == "matn-A"
    assert registry.get(TaskKind.AUDITOR, 2).status is PromptStatus.DRAFT
    assert registry.get(TaskKind.AUDITOR, 1).status is PromptStatus.PLACEHOLDER


def test_tasdiqlanmagan_yangi_versiya_tasdiqlanganini_bosib_otmaydi() -> None:
    registry = default_registry()
    registry.add(PromptVersion(TaskKind.AUDITOR, 3, "matn-A", PromptStatus.APPROVED, approved_by="Expert"))
    registry.add(PromptVersion(TaskKind.AUDITOR, 4, PLACEHOLDER_TEXT, PromptStatus.PLACEHOLDER))
    assert registry.latest_approved(TaskKind.AUDITOR).version == 3


def test_versiya_tartibi_va_ozgarmaslik_himoyalangan() -> None:
    registry = default_registry()
    for version in (1, 2, 4):  # takror va sakrash
        with pytest.raises(PromptVersionError):
            registry.add(
                PromptVersion(TaskKind.AUDITOR, version, "x", PromptStatus.APPROVED, approved_by="E")
            )
    assert len(registry.versions(TaskKind.AUDITOR)) == 2


def test_notogri_prompt_versiyasi_yaratilmaydi() -> None:
    with pytest.raises(PromptVersionError):
        PromptVersion(TaskKind.AUDITOR, 0, "x", PromptStatus.APPROVED, approved_by="E")
    with pytest.raises(PromptVersionError):
        PromptVersion(TaskKind.AUDITOR, 2, "   ", PromptStatus.APPROVED, approved_by="E")
    with pytest.raises(PromptVersionError):  # kim tasdiqlagani yo'q
        PromptVersion(TaskKind.AUDITOR, 2, "x", PromptStatus.APPROVED)
    with pytest.raises(PromptVersionError):  # joy egallovchi sifatida o'z matni
        PromptVersion(TaskKind.AUDITOR, 2, "oddiy matn", PromptStatus.PLACEHOLDER)


def test_mavjud_bolmagan_versiya_sorlansa_xato() -> None:
    with pytest.raises(PromptVersionError):
        default_registry().get(TaskKind.AUDITOR, 3)
    assert PromptRegistry().versions(TaskKind.AUDITOR) == ()


def test_tekshiruvchilar_arxitektura_4a_bilan_mos() -> None:
    assert REVIEWERS[TaskKind.LESSON_PLAN] == (TaskKind.METHODOLOGY, TaskKind.LINGUISTICS)
    assert REVIEWERS[TaskKind.TEST_EXAM] == (TaskKind.LINGUISTICS,)
    assert REVIEWERS[TaskKind.VIDEO_ANALYSIS] == (TaskKind.METHODOLOGY,)
    assert REVIEWERS[TaskKind.RESEARCH] == (TaskKind.AUDITOR,)
    # Hech bir vazifa o'zini o'zi tekshirmaydi.
    assert all(task not in reviewers for task, reviewers in REVIEWERS.items())


# --- AI-07: qoralamalar ---

_MAJBURIY_IBORALAR = (
    "o'zbek tilida",  # til
    "rasmiy baho",  # baho yo'q, maslahat/qoralama
    "maslahat",
    "manbasiz",  # faktni manbasiz aytmaslik
    "identifikator",  # iqtibos talabi
    "Ishonching yetarli bo'lmasa",  # ishonchsizlik
    "shaxsiy ma'lumot",
    "BMBA",
    "Milliy sertifikat",
    "rasmiy",
)


def test_har_qoralamada_majburiy_qoidalar_bor() -> None:
    registry = default_registry()
    for task in TaskKind:
        text = registry.get(task, 2).text
        for phrase in _MAJBURIY_IBORALAR:
            assert phrase in text, f"{task.value}: '{phrase}' yo'q"
        assert "ROL:" in text and "CHEGARALAR:" in text and "CHIQISH FORMATI" in text


def test_har_qoralamada_expert_uchun_tekshiruv_izohi_bor() -> None:
    for task in TaskKind:
        draft = default_registry().get(task, 2)
        assert draft.review_note and draft.review_note.startswith("Expert tekshirsin")
        assert draft.approved_by is None


def test_qoralamalar_modullarni_toliq_nomi_bilan_ataydi() -> None:
    import re

    for task in TaskKind:
        text = default_registry().get(task, 2).text
        # yolg'iz "L" yoki "P, I, L, L, A" kabi qisqartma bo'lmasin
        assert not re.search(r"\bP, I, L, L, A\b|\bL moduli\b|\bP moduli\b|\bI moduli\b|\bA moduli\b", text)


def test_auditor_qoralamasi_tekshiruv_mezonlari_va_toifalarni_beradi() -> None:
    text = default_registry().get(TaskKind.AUDITOR, 2).text
    for phrase in (
        "qabul",
        "tuzatish kerak",
        "rad",
        "manba bilan tasdiqlangan",
        "qisman tasdiqlangan",
        "ziddiyatli",
    ):
        assert phrase in text


def test_test_agenti_qoralamasi_rasmiy_savol_yasashni_taqiqlaydi() -> None:
    text = default_registry().get(TaskKind.TEST_EXAM, 2).text
    assert "AI yaratgan, rasmiy emas" in text and "o'ylab topma" in text


# --- mentor: qoralamaga faqat aniq ruxsat bilan ---


def test_chaqiruv_uchun_qoralama_faqat_ruxsat_bilan_joy_egallovchi_hech_qachon() -> None:
    registry = default_registry()
    for task in TaskKind:
        with pytest.raises(PromptNotApproved):
            registry.for_call(task)
        assert registry.for_call(task, allow_draft=True).status is PromptStatus.DRAFT
    only_placeholder = PromptRegistry()
    only_placeholder.add(PromptVersion(TaskKind.AUDITOR, 1, PLACEHOLDER_TEXT, PromptStatus.PLACEHOLDER))
    with pytest.raises(PromptNotApproved):
        only_placeholder.for_call(TaskKind.AUDITOR, allow_draft=True)


def test_tasdiqlangan_prompt_qoralamadan_ustun() -> None:
    registry = default_registry()
    registry.add(PromptVersion(TaskKind.AUDITOR, 3, "matn-A", PromptStatus.APPROVED, approved_by="Expert"))
    assert registry.for_call(TaskKind.AUDITOR, allow_draft=True).text == "matn-A"
    assert registry.for_call(TaskKind.AUDITOR).text == "matn-A"


def test_orkestrator_qoralamasi_faqat_yonaltiradi_va_agent_royxatini_beradi() -> None:
    text = default_registry().get(TaskKind.ORCHESTRATOR, 2).text
    assert '"agentlar"' in text and '"sabab"' in text
    for name in ("linguistics", "methodology", "lesson_plan", "test_exam", "video_analysis", "research"):
        assert name in text
    assert "o'zing mazmunli javob bermaysan" in text
