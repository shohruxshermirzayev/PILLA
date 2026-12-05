"""Vazifalar va promptlar ro'yxati (AI-04): faqat texnik tuzilma, versiyali.

Vazifa turlari docs/AI_MULTI_AGENT_ARCHITECTURE.md §4 dagi agentlarga mos. Pedagogik prompt matnini bu yerda
o'ylab topmaymiz: matnlar Expert/egasi tomonidan beriladi. Hozir har vazifada faqat joy egallovchi bor va u
`PLACEHOLDER` holatida; ishchi chaqiruvda ishlatib bo'lmaydi (`PromptNotApproved`), faqat tuzilma va testlar
uchun aniq so'ralganda olinadi. Tasdiqlangan versiya qo'shilganda eskilari o'zgarmaydi (o'zgarmas tarix).

AI-07: har vazifada `DRAFT` qoralama ham bor (prompt_drafts.py): agent roli, chegaralari va chiqish formati.
`DRAFT` ham ishchi chaqiruvda ishlatilmaydi — faqat `APPROVED`; Expert qoralamani ko'rib chiqib tasdiqlaydi
(yangi `APPROVED` versiya sifatida, qoralama o'zgarmaydi). Yagona istisno: mentor lokal/sinov rejimida
`AI_ALLOW_DRAFT_PROMPTS=true` bo'lsa qoralamani oladi (`for_call(..., allow_draft=True)`) va javobda buni
`prompt_status: "draft"` bilan ochiq ko'rsatadi.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum


class TaskKind(StrEnum):
    LINGUISTICS = "linguistics"
    METHODOLOGY = "methodology"
    LESSON_PLAN = "lesson_plan"
    TEST_EXAM = "test_exam"
    VIDEO_ANALYSIS = "video_analysis"
    RESEARCH = "research"
    PORTFOLIO_PROJECT = "portfolio_project"
    AUDITOR = "auditor"
    ORCHESTRATOR = "orchestrator"
    """Savolni mutaxassis agent(lar)ga yo'naltiradi (§3); o'zi mazmunli javob bermaydi."""


class PromptStatus(StrEnum):
    PLACEHOLDER = "placeholder"
    """Joy egallovchi: pedagogik matn hali berilmagan. Ishchi chaqiruvda ishlatilmaydi."""
    DRAFT = "draft"
    """Qoralama: rol, chegara, format bor, lekin Expert ko'rib chiqmagan. Ishchi chaqiruvda ishlatilmaydi."""
    APPROVED = "approved"
    """Matnni vakolatli inson (Expert/egasi) tasdiqlagan."""


PLACEHOLDER_TEXT = "[JOY EGALLOVCHI: prompt matni Expert tomonidan beriladi]"

#: O'zaro baholash: kim natijani tekshiradi (AI_MULTI_AGENT_ARCHITECTURE.md §4a). Ro'yxatda yo'q vazifa uchun
#: tekshiruvchi belgilanmagan.
REVIEWERS: dict[TaskKind, tuple[TaskKind, ...]] = {
    TaskKind.LESSON_PLAN: (TaskKind.METHODOLOGY, TaskKind.LINGUISTICS),
    TaskKind.TEST_EXAM: (TaskKind.LINGUISTICS,),
    TaskKind.VIDEO_ANALYSIS: (TaskKind.METHODOLOGY,),
    TaskKind.RESEARCH: (TaskKind.AUDITOR,),
}


class PromptNotApproved(Exception):
    """Vazifa uchun tasdiqlangan prompt yo'q."""

    def __init__(self, task: TaskKind) -> None:
        super().__init__(f"tasdiqlangan prompt yo'q: {task.value}")
        self.task = task


class PromptVersionError(Exception):
    """Versiya tartibi yoki o'zgarmaslik qoidasi buzildi."""


@dataclass(frozen=True)
class PromptVersion:
    task: TaskKind
    version: int
    text: str
    status: PromptStatus
    # Kim tasdiqlagani (rol yoki ism); APPROVED uchun majburiy.
    approved_by: str | None = None
    # Qoralama uchun majburiy: Expert nimani tekshirishi kerak.
    review_note: str | None = None

    def __post_init__(self) -> None:
        if self.version < 1:
            raise PromptVersionError("versiya 1 dan boshlanadi")
        if not self.text.strip():
            raise PromptVersionError("prompt matni bo'sh")
        if self.status is PromptStatus.APPROVED and not self.approved_by:
            raise PromptVersionError("tasdiqlangan prompt uchun tasdiqlagan kishi ko'rsatilishi kerak")
        if self.status is PromptStatus.DRAFT and not (self.review_note and self.review_note.strip()):
            raise PromptVersionError(
                "qoralama uchun Expert nimani tekshirishi (review_note) ko'rsatilishi kerak"
            )
        if self.status is PromptStatus.DRAFT and self.text == PLACEHOLDER_TEXT:
            raise PromptVersionError("qoralama matni joy egallovchi bo'lishi mumkin emas")
        if self.status is PromptStatus.PLACEHOLDER and self.text != PLACEHOLDER_TEXT:
            raise PromptVersionError("joy egallovchi matni o'zgartirilmaydi")


@dataclass
class PromptRegistry:
    _versions: dict[TaskKind, list[PromptVersion]] = field(default_factory=dict)

    def add(self, prompt: PromptVersion) -> None:
        """Yangi versiya faqat oxirgisidan keyingi raqam bilan qo'shiladi; mavjudi o'zgartirilmaydi."""
        history = self._versions.setdefault(prompt.task, [])
        expected = len(history) + 1
        if prompt.version != expected:
            raise PromptVersionError(f"{prompt.task.value}: keyingi versiya {expected} bo'lishi kerak")
        history.append(prompt)

    def versions(self, task: TaskKind) -> tuple[PromptVersion, ...]:
        return tuple(self._versions.get(task, ()))

    def get(self, task: TaskKind, version: int) -> PromptVersion:
        history = self._versions.get(task, [])
        if not 1 <= version <= len(history):
            raise PromptVersionError(f"{task.value}: {version}-versiya yo'q")
        return history[version - 1]

    def latest_approved(self, task: TaskKind) -> PromptVersion:
        """Ishchi chaqiruv uchun: oxirgi *tasdiqlangan* versiya. Yo'q bo'lsa `PromptNotApproved`."""
        for prompt in reversed(self._versions.get(task, [])):
            if prompt.status is PromptStatus.APPROVED:
                return prompt
        raise PromptNotApproved(task)

    def for_call(self, task: TaskKind, *, allow_draft: bool = False) -> PromptVersion:
        """Chaqiruv uchun prompt: tasdiqlangani; u yo'q bo'lsa — faqat ruxsat berilganda — oxirgi qoralama.

        Joy egallovchi hech qachon qaytmaydi. Ruxsat yo'q yoki qoralama ham yo'q bo'lsa `PromptNotApproved`.
        """
        try:
            return self.latest_approved(task)
        except PromptNotApproved:
            if not allow_draft:
                raise
        for prompt in reversed(self._versions.get(task, [])):
            if prompt.status is PromptStatus.DRAFT:
                return prompt
        raise PromptNotApproved(task)


def default_registry() -> PromptRegistry:
    """Har vazifa uchun: 1-versiya joy egallovchi, 2-versiya `DRAFT` qoralama (ikkalasi ham ishchi emas)."""
    from pilla_ai.prompt_drafts import DRAFTS  # sikl bo'lmasligi uchun kechiktirilgan import

    registry = PromptRegistry()
    for task in TaskKind:
        registry.add(PromptVersion(task, 1, PLACEHOLDER_TEXT, PromptStatus.PLACEHOLDER))
        draft = DRAFTS[task]
        registry.add(PromptVersion(task, 2, draft.text, PromptStatus.DRAFT, review_note=draft.review_note))
    return registry
