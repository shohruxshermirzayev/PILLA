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


def test_vazifa_turlari_arxitekturadagi_sakkiz_agentga_mos() -> None:
    assert {t.value for t in TaskKind} == {
        "linguistics",
        "methodology",
        "lesson_plan",
        "test_exam",
        "video_analysis",
        "research",
        "portfolio_project",
        "auditor",
    }


def test_standart_royxatda_har_vazifada_faqat_joy_egallovchi_bor() -> None:
    registry = default_registry()
    for task in TaskKind:
        (only,) = registry.versions(task)
        assert only.version == 1 and only.status is PromptStatus.PLACEHOLDER and only.text == PLACEHOLDER_TEXT


def test_joy_egallovchi_ishchi_chaqiruvda_ishlatilmaydi() -> None:
    registry = default_registry()
    for task in TaskKind:
        with pytest.raises(PromptNotApproved):
            registry.latest_approved(task)


def test_tasdiqlangan_versiya_qoshilgach_oxirgisi_olinadi_eskilari_saqlanadi() -> None:
    registry = default_registry()
    registry.add(PromptVersion(TaskKind.AUDITOR, 2, "matn-A", PromptStatus.APPROVED, approved_by="Expert"))
    registry.add(PromptVersion(TaskKind.AUDITOR, 3, "matn-B", PromptStatus.APPROVED, approved_by="Expert"))
    assert registry.latest_approved(TaskKind.AUDITOR).text == "matn-B"
    assert registry.get(TaskKind.AUDITOR, 2).text == "matn-A"
    assert registry.get(TaskKind.AUDITOR, 1).status is PromptStatus.PLACEHOLDER


def test_tasdiqlanmagan_yangi_versiya_tasdiqlanganini_bosib_otmaydi() -> None:
    registry = default_registry()
    registry.add(PromptVersion(TaskKind.AUDITOR, 2, "matn-A", PromptStatus.APPROVED, approved_by="Expert"))
    registry.add(PromptVersion(TaskKind.AUDITOR, 3, PLACEHOLDER_TEXT, PromptStatus.PLACEHOLDER))
    assert registry.latest_approved(TaskKind.AUDITOR).version == 2


def test_versiya_tartibi_va_ozgarmaslik_himoyalangan() -> None:
    registry = default_registry()
    for version in (1, 3):  # takror va sakrash
        with pytest.raises(PromptVersionError):
            registry.add(
                PromptVersion(TaskKind.AUDITOR, version, "x", PromptStatus.APPROVED, approved_by="E")
            )
    assert len(registry.versions(TaskKind.AUDITOR)) == 1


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
        default_registry().get(TaskKind.AUDITOR, 2)
    assert PromptRegistry().versions(TaskKind.AUDITOR) == ()


def test_tekshiruvchilar_arxitektura_4a_bilan_mos() -> None:
    assert REVIEWERS[TaskKind.LESSON_PLAN] == (TaskKind.METHODOLOGY, TaskKind.LINGUISTICS)
    assert REVIEWERS[TaskKind.TEST_EXAM] == (TaskKind.LINGUISTICS,)
    assert REVIEWERS[TaskKind.VIDEO_ANALYSIS] == (TaskKind.METHODOLOGY,)
    assert REVIEWERS[TaskKind.RESEARCH] == (TaskKind.AUDITOR,)
    # Hech bir vazifa o'zini o'zi tekshirmaydi.
    assert all(task not in reviewers for task, reviewers in REVIEWERS.items())
