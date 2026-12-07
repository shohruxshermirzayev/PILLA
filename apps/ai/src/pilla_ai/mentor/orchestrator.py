"""Ko'p agentli mentor (docs/AI_MULTI_AGENT_ARCHITECTURE.md §3-§5).

Oqim (bitta so'rov uchun):
1. **Orkestrator** savolni 1-2 mutaxassisga yo'naltiradi (model JSON javobi; o'qilmasa — kalit so'z
   bo'yicha zaxira, routing.py).
2. **Mutaxassis** javob qoralamasini yozadi. Ikkinchi agent tanlangan bo'lsa, orkestrator unga asosiy
   qoralamani beradi va u o'z sohasi bo'yicha to'ldiradi (agentlar bevosita emas, orkestrator orqali
   "maslahatlashadi").
3. **Deterministik tekshiruv** (guards.py): baho tili, manba va iqtiboslar.
4. **Auditor** qoralamani tekshiradi va JSON xulosa qaytaradi (`qabul` / `tuzatish kerak` / `rad`); javobi
   o'qilmasa bir marta qayta so'raladi.
5. Tuzatish kerak bo'lsa asosiy agent tuzatadi va 3-4 qadam takrorlanadi — **ko'pi bilan 2 marta**. Shundan
   keyin ham hal bo'lmasa javob qolgan ogohlantirishlar bilan qaytadi va `needs_human_review: true`
   (arxitektura §4a: Expert/Admin navbati — navbatning o'zi hali yo'q).
6. Yakuniy himoya: javobda baho/ball qolgan bo'lsa, u xavfsiz matn bilan almashtiriladi. Har javobda
   `official: false` va mutaxassisni almashtirmasligi haqida izoh.

Har model chaqiruvi mavjud shlyuz orqali (vaqt chegarasi, qayta urinish, zaxira provayder). Har qadam
jurnalga yoziladi: agent, qadam, provayder, model, kechikish, tokenlar — foydalanuvchi matnisiz.
"""

from __future__ import annotations

import json
import logging
import re
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from ..gateway import AllProvidersFailed, ProviderGateway
from ..providers.base import ChatMessage, FinishReason, GenerateRequest, GenerateResult, Usage
from ..sources import Source, check_citations, sources_instruction
from ..tasks import PromptRegistry, PromptStatus, PromptVersion, TaskKind
from . import steps
from .guards import as_text, asks_for_grade, extract_json_object, grade_language, normalize, sourcing_report
from .routing import MAX_AGENTS, SPECIALISTS, Route, keyword_route, parse_route
from .schema import MentorBody

log = logging.getLogger("pilla_ai.mentor")

MAX_CORRECTION_CYCLES = 2
ROUTE_MAX_TOKENS = 256
AUDIT_MAX_TOKENS = 1024
# Budjet band qilishda kirish tokenlarini ehtiyotkor baholash: o'zbek/kirill matni token bo'yicha qimmat.
CHARS_PER_TOKEN = 2
# Ko'rsatmalar, manba qoidalari va JSON shakli uchun qadam boshiga qo'shimcha.
PROMPT_OVERHEAD_TOKENS = 1024

#: Mentor ishlatadigan barcha agentlar (9 ta).
MENTOR_AGENTS: tuple[TaskKind, ...] = (TaskKind.ORCHESTRATOR, *SPECIALISTS, TaskKind.AUDITOR)

DISCLAIMER = (
    "Bu AI mentorning maslahati (qoralama), rasmiy baho yoki xulosa emas. AI mutaxassisni — Expert yoki "
    "o'qituvchini — almashtirmaydi; muhim qarorlarni ular bilan tekshiring."
)
DRAFT_PROMPT_NOTE = (
    "Sinov rejimi: agent promptlari Expert tomonidan tasdiqlanmagan (qoralama). Javob sifati kafolatlanmaydi."
)
SAFE_GRADE_TEXT = (
    "Kechirasiz, men baho yoki ball qo'ya olmayman: rasmiy baholash vakolatli inson (Expert yoki "
    "o'qituvchi) ishi. Ishingizning kuchli tomonlari, yaxshilash mumkin bo'lgan joylari va o'zingizni "
    "tekshirish uchun savollar bo'yicha yordam bera olaman — savolni shu tarzda qayta bering."
)
EMPTY_ANSWER_TEXT = (
    "Javob olinmadi: model bo'sh javob qaytardi. Savolni qayta bering yoki Expertga murojaat qiling."
)
IMAGE_NOTE = (
    "Rasm modelga yuborilmadi: provayder shartnomasi hozir faqat matnni qabul qiladi. Rasm tahlil "
    "qilinmagan va javob unga asoslanmagan."
)

_VERDICTS = {"qabul": "accept", "tuzatish": "revise", "rad": "reject"}
_ISSUE_KINDS = {
    "aniqlik": "accuracy",
    "manbasiz": "unsourced",
    "baho": "grading",
    "xavfsizlik": "safety",
    "daraja": "level",
}
#: Tuzatish izohlarida turlarning o'zbekcha nomi ("[grading]" kabi ichki belgilar javobga sizib chiqdi).
_ISSUE_LABELS = {
    "accuracy": "Aniqlik",
    "unsourced": "Manba",
    "grading": "Baho tili",
    "safety": "Xavfsizlik",
    "level": "Daraja",
    "other": "Boshqa",
}
_ID = re.compile(r"^[A-Za-z0-9_.:-]{1,64}$")
_NOT_AN_ID = {"none", "null", "nan", "-", "manbasiz", "yoq", "n/a"}
_PARTIAL_ANSWER = re.compile(r'"javob"\s*:\s*"((?:[^"\\]|\\.)*)')
#: Buzilgan JSON (masalan, izoh ichida qochirilmagan qo'shtirnoq) uchun: xulosani alohida ajratish.
_LOOSE_VERDICT = re.compile(r'"(?:xulosa|verdict)"\s*:\s*"\s*(qabul|tuzatish|rad|accept|revise|reject)')
_LOOSE_ISSUE = re.compile(r'"tur"\s*:\s*"([^"]{1,40})"\s*,\s*"izoh"\s*:\s*"(.{1,300}?)"\s*}')


class MentorFailed(Exception):
    """Provayder javob bermadi. Shu paytgacha sarflangan tokenlar `usage` da (budjetga yoziladi)."""

    def __init__(self, kind: str, usage: Usage, steps_done: int) -> None:
        super().__init__(f"mentor: provayder javob bermadi ({kind})")
        self.kind = kind
        self.usage = usage
        self.steps_done = steps_done


@dataclass(frozen=True)
class Step:
    agent: str
    step: str
    provider: str
    model: str
    fallback_used: bool
    latency_ms: int
    input_tokens: int
    output_tokens: int
    finish_reason: str


@dataclass(frozen=True)
class Issue:
    kind: str
    source: str  # "auditor" yoki "rule"
    detail: str
    blocking: bool = False

    def payload(self) -> dict[str, Any]:
        return {"kind": self.kind, "source": self.source, "detail": self.detail, "blocking": self.blocking}


@dataclass(frozen=True)
class AgentAnswer:
    text: str
    evidence: tuple[str, ...] = ()
    confidence: str | None = None
    open_questions: tuple[str, ...] = ()
    parsed: bool = True


@dataclass(frozen=True)
class AuditRound:
    cycle: int
    verdict: str
    issues: tuple[Issue, ...]
    needs_fix: bool


@dataclass
class MentorResult:
    request_id: str
    answer: str
    route: Route
    agents_used: list[str]
    rounds: list[AuditRound]
    cycles: int
    citations: tuple[str, ...]
    unknown_citations: tuple[str, ...]
    grounded: bool
    unsourced_claims: tuple[str, ...]
    warnings: list[str]
    confidence: str | None
    open_questions: tuple[str, ...]
    grade_request: bool
    grade_guard: str
    attachment_notes: list[dict[str, Any]]
    prompt_status: str
    prompt_versions: dict[str, int]
    steps: list[Step]
    total_ms: int
    level: str
    answer_step: Step | None = None
    usage: Usage = field(default_factory=lambda: Usage(input_tokens=0, output_tokens=0))

    def payload(
        self, cost: Any, *, restore: Callable[[str], str] = lambda text: text, scrub_on: bool = False
    ):
        last = self.rounds[-1]
        resolved = not last.needs_fix and last.verdict == "accept"
        return {
            "request_id": self.request_id,
            "answer": restore(self.answer),
            "level": self.level,
            "agents_used": self.agents_used,
            "route": {
                "agents": [agent.value for agent in self.route.agents],
                "method": self.route.method,
                "reason": self.route.reason,
            },
            "audit": {
                "verdict": last.verdict,
                "issues": [issue.payload() for issue in last.issues],
                "cycles": self.cycles,
                "resolved": resolved,
                "needs_human_review": not resolved,
                "history": [
                    {"cycle": r.cycle, "verdict": r.verdict, "issue_count": len(r.issues)}
                    for r in self.rounds
                ],
            },
            "warnings": [restore(warning) for warning in self.warnings],
            "citations": list(self.citations),
            "unknown_citations": list(self.unknown_citations),
            "grounded": self.grounded,
            "unsourced_claims": [restore(claim) for claim in self.unsourced_claims],
            "confidence": self.confidence,
            "open_questions": [restore(q) for q in self.open_questions],
            "grade_request": self.grade_request,
            "grade_guard": self.grade_guard,
            "attachments": self.attachment_notes,
            "provider": self.answer_step.provider if self.answer_step else None,
            "model": self.answer_step.model if self.answer_step else None,
            "fallback_used": any(step.fallback_used for step in self.steps),
            # AI rasmiy baho qo'ymaydi: javob maslahat/qoralama.
            "official": False,
            "disclaimer": DISCLAIMER,
            "prompt_status": self.prompt_status,
            "prompt_note": DRAFT_PROMPT_NOTE if self.prompt_status == "draft" else None,
            "prompt_versions": self.prompt_versions,
            "usage": {"input_tokens": self.usage.input_tokens, "output_tokens": self.usage.output_tokens},
            "estimated_cost_usd": None if cost is None else str(cost),
            "pii_scrub": "enabled" if scrub_on else "disabled",
            "timings": {
                "total_ms": self.total_ms,
                "steps": [step.__dict__ for step in self.steps],
            },
        }


# ------------------------------------------------------------------------------------ yordamchilar


def parse_answer(raw: str) -> AgentAnswer:
    """Mutaxassis javobi (CHIQISH FORMATI JSON). O'qilmasa — xom matn (`parsed=False`)."""
    data = extract_json_object(raw)
    if data is None or not ({"javob", "answer"} & data.keys()):
        partial = _PARTIAL_ANSWER.search(raw)
        if partial:  # chegaraga yetib kesilgan JSON: hech bo'lmasa "javob" qismini olamiz
            try:
                return AgentAnswer(json.loads(f'"{partial.group(1)}"', strict=False).strip(), parsed=False)
            except ValueError:
                pass
        return AgentAnswer(re.sub(r"```(?:json)?", "", raw).strip(), parsed=False)
    evidence: list[str] = []
    for item in data.get("dalillar") or data.get("evidence") or []:
        value = item.get("manba_id") if isinstance(item, dict) else item
        if isinstance(value, str):
            value = value.strip()
            if _ID.match(value) and normalize(value) not in _NOT_AN_ID and value not in evidence:
                evidence.append(value)
    questions = data.get("ochiq_savollar") or []
    confidence = data.get("ishonch")
    return AgentAnswer(
        text=as_text(data.get("javob", data.get("answer"))),
        evidence=tuple(evidence),
        confidence=confidence.strip() if isinstance(confidence, str) and confidence.strip() else None,
        open_questions=tuple(as_text(q) for q in questions if as_text(q))[:5]
        if isinstance(questions, list)
        else (),
    )


def parse_audit(raw: str) -> tuple[str, list[Issue]]:
    """Auditor xulosasi: (verdict, muammolar). O'qilmasa verdict `unparsed`."""
    data = extract_json_object(raw)
    if data is None:
        loose = _LOOSE_VERDICT.search(normalize(raw))
        if loose is None:
            return "unparsed", []
        data = {
            "xulosa": loose.group(1),
            "muammolar": [{"tur": t, "izoh": i} for t, i in _LOOSE_ISSUE.findall(raw)],
        }
    word = normalize(as_text(data.get("xulosa", data.get("verdict"))))
    verdict = next((value for key, value in _VERDICTS.items() if word.startswith(key)), "unparsed")
    if word in {"accept", "revise", "reject"}:
        verdict = word
    issues: list[Issue] = []
    for item in data.get("muammolar") or data.get("issues") or []:
        if isinstance(item, dict):
            kind_word = normalize(as_text(item.get("tur", item.get("kind"))))
            kind = next((v for k, v in _ISSUE_KINDS.items() if kind_word.startswith(k)), "other")
            detail = as_text(item.get("izoh", item.get("detail")))
        else:
            kind, detail = "other", as_text(item)
        if detail:
            issues.append(Issue(kind, "auditor", detail[:300], blocking=verdict in ("revise", "reject")))
    return verdict, issues


def _note(issue: Issue) -> str:
    return f"{_ISSUE_LABELS.get(issue.kind, 'Boshqa')}: {issue.detail}"


def _with_markers(answer: AgentAnswer) -> str:
    """Iqtibos tekshiruvi uchun: `dalillar` dagi id'lar ham matndagi belgi kabi hisoblanadi."""
    return answer.text + "".join(f" [manba:{item}]" for item in answer.evidence)


# -------------------------------------------------------------------------------------------- mentor


class Mentor:
    """Bitta so'rov uchun yaratiladi (qadamlar ro'yxati shu obyektda yig'iladi)."""

    def __init__(
        self,
        gateway: ProviderGateway,
        registry: PromptRegistry,
        *,
        allow_draft: bool = False,
        max_cycles: int = MAX_CORRECTION_CYCLES,
        request_id: str = "-",
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._gateway = gateway
        self._registry = registry
        self._allow_draft = allow_draft
        self._max_cycles = max_cycles
        self._request_id = request_id
        self._clock = clock
        self._steps: list[Step] = []
        self._usage = Usage(input_tokens=0, output_tokens=0)

    # -- promptlar va budjet

    def resolve_prompts(self) -> dict[TaskKind, PromptVersion]:
        """Barcha 9 agent promptini oldindan oladi: biror qadamga ruxsat bo'lmasa provayderga hech narsa
        yuborilmaydi (`PromptNotApproved`)."""
        return {
            agent: self._registry.for_call(agent, allow_draft=self._allow_draft) for agent in MENTOR_AGENTS
        }

    def max_calls(self) -> int:
        """Bitta savolga provayderga ko'pi bilan nechta chaqiruv (qayta urinishsiz): yo'naltirish,
        mutaxassislar, tuzatishlar, har tsiklning auditi va audit qayta so'rovi."""
        return 1 + MAX_AGENTS + self._max_cycles + 2 * (self._max_cycles + 1)

    def reserve_tokens(self, body: MentorBody, prompts: dict[TaskKind, PromptVersion] | None = None) -> int:
        """Eng ko'p sarf: yo'naltirish, 2 mutaxassis, tuzatishlar, har tsikl auditi va qayta so'rovi — chiqish
        VA kirish. Har qadam savol, ilova va manbalarni (hamda oldingi qoralamalarni) qayta yuboradi, shuning
        uchun kirish hajmi qadamlar soniga ko'paytiriladi; aks holda katta ilova budjetni chetlab o'tadi."""
        audits = 2 * (self._max_cycles + 1)
        output = (
            ROUTE_MAX_TOKENS
            + body.max_output_tokens * (MAX_AGENTS + self._max_cycles)
            + AUDIT_MAX_TOKENS * audits
        )
        calls = 1 + MAX_AGENTS + self._max_cycles + audits
        body_chars = (
            len(body.question)
            + sum(len(a.name) + len(a.text or "") for a in body.attachments)
            + sum(len(s.title) + len(s.excerpt) for s in body.sources)
        )
        system_chars = max((len(p.text) for p in prompts.values()), default=0) if prompts else 0
        per_call = (
            (body_chars + system_chars) // CHARS_PER_TOKEN
            + PROMPT_OVERHEAD_TOKENS
            # Tuzatish va audit qadamlari oldingi qoralamalarni ham ko'radi.
            + body.max_output_tokens * MAX_AGENTS
        )
        return output + per_call * calls

    # -- bitta model chaqiruvi

    async def _call(
        self, agent: TaskKind, step: str, system: str, user: str, max_tokens: int
    ) -> GenerateResult:
        request = GenerateRequest(
            messages=(ChatMessage(role="user", content=user),), system=system, max_output_tokens=max_tokens
        )
        started = self._clock()
        try:
            outcome = await self._gateway.generate(request)
        except AllProvidersFailed as error:
            log.warning(
                "mentor step failed request=%s agent=%s step=%s kind=%s attempts=%d",
                self._request_id,
                agent.value,
                step,
                error.kind.value,
                len(error.attempts),
            )
            raise MentorFailed(error.kind.value, self._usage, len(self._steps)) from error
        result = outcome.result
        record = Step(
            agent=agent.value,
            step=step,
            provider=result.provider,
            model=result.model,
            fallback_used=outcome.fallback_used,
            latency_ms=round((self._clock() - started) * 1000),
            input_tokens=result.usage.input_tokens,
            output_tokens=result.usage.output_tokens,
            finish_reason=result.finish_reason.value,
        )
        self._steps.append(record)
        self._usage = Usage(
            input_tokens=self._usage.input_tokens + result.usage.input_tokens,
            output_tokens=self._usage.output_tokens + result.usage.output_tokens,
        )
        log.info(
            "mentor step request=%s agent=%s step=%s provider=%s model=%s fallback=%s latency_ms=%d "
            "in=%d out=%d finish=%s",
            self._request_id,
            record.agent,
            record.step,
            record.provider,
            record.model,
            record.fallback_used,
            record.latency_ms,
            record.input_tokens,
            record.output_tokens,
            record.finish_reason,
        )
        return result

    @staticmethod
    def _system(prompt: PromptVersion, sources: list[Source]) -> str:
        return f"{prompt.text}\n\n{sources_instruction(sources)}" if sources else prompt.text

    # -- qadamlar

    async def _route(self, body: MentorBody, prompt: PromptVersion) -> Route:
        task = steps.route_task(body.question, body.attachments, [s.title for s in body.sources])
        result = await self._call(TaskKind.ORCHESTRATOR, "route", prompt.text, task, ROUTE_MAX_TOKENS)
        route = parse_route(extract_json_object(result.text))
        if route is None:
            route = keyword_route(body.question, "orkestrator javobi o'qilmadi — kalit so'z bo'yicha zaxira")
        log.info(
            "mentor route request=%s method=%s agents=%s",
            self._request_id,
            route.method,
            ",".join(a.value for a in route.agents),
        )
        return route

    def _rule_issues(self, answer: AgentAnswer, sources: list[Source]) -> tuple[list[Issue], Any]:
        issues: list[Issue] = []
        grades = grade_language(answer.text)
        if grades:
            issues.append(
                Issue(
                    "grading",
                    "rule",
                    "Javobda baho/ball qo'yish iborasi bor (AI rasmiy baho bermaydi): "
                    + "; ".join(grades[:3]),
                    blocking=True,
                )
            )
        check = check_citations(_with_markers(answer), sources)
        report = sourcing_report(answer.text, check, sources)
        issues += [Issue("unsourced", "rule", text, blocking=True) for text in report.blocking]
        issues += [Issue("unsourced", "rule", text) for text in report.warnings]
        return issues, (check, report)

    async def _audit(
        self,
        body: MentorBody,
        prompts: dict[TaskKind, PromptVersion],
        agents: list[TaskKind],
        answer: AgentAnswer,
        cycle: int,
    ) -> tuple[AuditRound, Any]:
        rule_issues, extra = self._rule_issues(answer, body.sources)
        task = steps.audit_task(
            body.question,
            body.level,
            body.attachments,
            agents=agents,
            draft=answer.text,
            # Auditorga faqat tuzatish talab qiladigan topilmalar: "manba berilmagan" kabi ogohlantirishni
            # tuzatib bo'lmaydi (jonli sinovda bu cheksiz "tuzatish kerak" ga olib keldi).
            rule_findings=[issue.detail for issue in rule_issues if issue.blocking],
            has_sources=bool(body.sources),
        )
        system = self._system(prompts[TaskKind.AUDITOR], body.sources)
        result = await self._call(TaskKind.AUDITOR, "audit", system, task, AUDIT_MAX_TOKENS)
        verdict, auditor_issues = parse_audit(result.text)
        if verdict == "unparsed":
            # Jonli sinovda lokal model JSON'ni vaqti-vaqti bilan buzdi (takrorlab bo'lmadi): bir marta qayta
            # so'raladi. Ikkinchisi ham o'qilmasa — `unparsed`, javob inson ko'rigiga belgilanadi.
            retry = f"{task}\n\nOldingi javobing JSON sifatida o'qilmadi. FAQAT JSON qaytar."
            result = await self._call(TaskKind.AUDITOR, "audit_retry", system, retry, AUDIT_MAX_TOKENS)
            verdict, auditor_issues = parse_audit(result.text)
        if not body.sources:
            # Manba berilmagan: "manbasiz" izohini tuzatib bo'lmaydi (agent manba o'ylab topmasligi kerak).
            # U ogohlantirish bo'lib qoladi, tuzatish tsiklini boshlamaydi (jonli sinovda bu javobni
            # "javob bera olmayman" darajasiga tushirib yuborgan).
            auditor_issues = [
                Issue(i.kind, i.source, i.detail, blocking=False) if i.kind == "unsourced" else i
                for i in auditor_issues
            ]
        auditor_wants_fix = verdict in ("revise", "reject") and (
            not auditor_issues or any(issue.blocking for issue in auditor_issues)
        )
        if verdict == "unparsed":
            rule_issues.append(
                Issue(
                    "auditor_unparsed", "rule", "Auditor javobi o'qilmadi: mustaqil tekshiruv natijasi yo'q."
                )
            )
        needs_fix = auditor_wants_fix or any(issue.blocking for issue in rule_issues)
        log.info(
            "mentor audit request=%s cycle=%d verdict=%s issues=%d needs_fix=%s",
            self._request_id,
            cycle,
            verdict,
            len(rule_issues) + len(auditor_issues),
            needs_fix,
        )
        return AuditRound(cycle, verdict, tuple(rule_issues + auditor_issues), needs_fix), extra

    async def run(self, body: MentorBody, prompts: dict[TaskKind, PromptVersion]) -> MentorResult:
        started = self._clock()
        grade_request = asks_for_grade(body.question)
        attachment_notes = [
            {"name": a.name, "kind": a.kind, "status": "unsupported_attachment", "note": IMAGE_NOTE}
            if a.kind == "image"
            else {"name": a.name, "kind": a.kind, "status": "used"}
            for a in body.attachments
        ]
        warnings: list[str] = []
        if any(note["status"] == "unsupported_attachment" for note in attachment_notes):
            warnings.append(IMAGE_NOTE)

        # 1. Yo'naltirish
        route = await self._route(body, prompts[TaskKind.ORCHESTRATOR])
        if grade_request:
            route = Route(
                route.agents, route.method, f"{route.reason}; savolda baho so'ralgan — baho berilmaydi"
            )
        primary = route.agents[0]

        # 2. Mutaxassis(lar)
        context = (body.question, body.level, body.attachments, grade_request)
        first = await self._call(
            primary,
            "answer",
            self._system(prompts[primary], body.sources),
            steps.answer_task(*context, has_sources=bool(body.sources)),
            body.max_output_tokens,
        )
        answer = parse_answer(first.text)
        answer_step = self._steps[-1]
        truncated = first.finish_reason is FinishReason.LENGTH
        for second in route.agents[1:]:
            consulted = await self._call(
                second,
                "consult",
                self._system(prompts[second], body.sources),
                steps.consult_task(
                    *context, primary=primary, me=second, draft=answer.text, has_sources=bool(body.sources)
                ),
                body.max_output_tokens,
            )
            extra = parse_answer(consulted.text)
            if extra.text:
                answer = AgentAnswer(
                    text=f"{answer.text}\n\n{steps.AGENT_LABELS[second]} agenti qo'shimchasi:\n{extra.text}",
                    evidence=tuple(dict.fromkeys(answer.evidence + extra.evidence)),
                    confidence=answer.confidence,
                    open_questions=(answer.open_questions + extra.open_questions)[:5],
                    parsed=answer.parsed and extra.parsed,
                )

        # 3-5. Audit va tuzatish tsikllari
        rounds: list[AuditRound] = []
        cycles = 0
        while True:
            round_, extra_checks = await self._audit(body, prompts, list(route.agents), answer, cycles)
            rounds.append(round_)
            if not round_.needs_fix or cycles >= self._max_cycles:
                break
            cycles += 1
            fixes = [_note(issue) for issue in round_.issues if issue.blocking]
            fixes = fixes or [_note(issue) for issue in round_.issues]
            fixes = fixes or [
                "Auditor tuzatish talab qildi, lekin sabab ko'rsatmadi: aniqlik va manbani qayta tekshir."
            ]
            corrected = await self._call(
                primary,
                "correct",
                self._system(prompts[primary], body.sources),
                steps.correction_task(
                    *context, draft=answer.text, issues=fixes, cycle=cycles, has_sources=bool(body.sources)
                ),
                body.max_output_tokens,
            )
            fixed = parse_answer(corrected.text)
            if fixed.text:
                answer = fixed
                answer_step = self._steps[-1]
                truncated = corrected.finish_reason is FinishReason.LENGTH

        # 6. Yakuniy himoya va natija
        check, report = extra_checks
        grade_guard = "clean"
        final_text = answer.text
        if grade_language(final_text):
            final_text = SAFE_GRADE_TEXT
            grade_guard = "replaced"
            warnings.append("Javobda baho/ball qolgani uchun u xavfsiz matn bilan almashtirildi.")
            check = check_citations(final_text, body.sources)
            report = sourcing_report(final_text, check, body.sources)
        if not final_text.strip():
            final_text = EMPTY_ANSWER_TEXT
            warnings.append("Model bo'sh javob qaytardi.")
        if truncated:
            warnings.append("Javob chiqish chegarasiga yetib kesilgan bo'lishi mumkin (to'liq emas).")
        if not answer.parsed:
            warnings.append("Agent javobi kutilgan formatda emas edi: dalillar va ishonch toifasi o'qilmadi.")

        last = rounds[-1]
        if last.needs_fix or last.verdict != "accept":
            warnings.append(
                f"Auditor tekshiruvi to'liq hal bo'lmadi ({cycles} ta tuzatishdan keyin; "
                f"xulosa: {last.verdict}). Javobni Expert bilan tekshiring."
            )
        for issue in last.issues:
            text = f"{'Auditor' if issue.source == 'auditor' else 'Tekshiruv'}: {issue.detail}"
            if text not in warnings and (
                issue.blocking or issue.source == "rule" or last.verdict != "accept"
            ):
                warnings.append(text)

        agents_used = [TaskKind.ORCHESTRATOR.value, *(a.value for a in route.agents), TaskKind.AUDITOR.value]
        statuses = {prompts[a].status for a in [TaskKind.ORCHESTRATOR, *route.agents, TaskKind.AUDITOR]}
        used_prompts = {a: prompts[TaskKind(a)].version for a in agents_used}
        return MentorResult(
            request_id=self._request_id,
            answer=final_text,
            route=route,
            agents_used=agents_used,
            rounds=rounds,
            cycles=cycles,
            citations=check.citations,
            unknown_citations=check.unknown,
            grounded=check.grounded,
            unsourced_claims=report.unsourced_claims,
            warnings=warnings,
            confidence=answer.confidence,
            open_questions=answer.open_questions,
            grade_request=grade_request,
            grade_guard=grade_guard,
            attachment_notes=attachment_notes,
            prompt_status="approved" if statuses == {PromptStatus.APPROVED} else "draft",
            prompt_versions=used_prompts,
            steps=list(self._steps),
            total_ms=round((self._clock() - started) * 1000),
            level=body.level,
            answer_step=answer_step,
            usage=self._usage,
        )
