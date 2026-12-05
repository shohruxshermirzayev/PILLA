"""Yo'naltirish: savolga qaysi mutaxassis agent(lar) javob beradi.

Asosiy yo'l — orkestrator-model cheklangan JSON qaytaradi (`{"agentlar": [...], "sabab": "..."}`). Javob
o'qilmasa yoki ro'yxatdan tashqari nom bo'lsa — deterministik kalit so'z bo'yicha zaxira yo'naltirish.
Kalit so'zlar ro'yxati ham QORALAMA: Expert to'ldiradi (prompt_drafts.py, orkestrator review_note).
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Literal

from ..tasks import TaskKind
from .guards import as_text, normalize

#: Javob beradigan mutaxassislar (orkestrator va Auditor bunga kirmaydi).
SPECIALISTS: tuple[TaskKind, ...] = (
    TaskKind.LINGUISTICS,
    TaskKind.METHODOLOGY,
    TaskKind.LESSON_PLAN,
    TaskKind.TEST_EXAM,
    TaskKind.VIDEO_ANALYSIS,
    TaskKind.RESEARCH,
    TaskKind.PORTFOLIO_PROJECT,
)
MAX_AGENTS = 2
#: Hech bir kalit so'z topilmasa: umumiy pedagogik maslahat.
DEFAULT_AGENT = TaskKind.METHODOLOGY

#: Model qaytarishi mumkin bo'lgan qisqa nomlar.
_ALIASES = {
    "video": TaskKind.VIDEO_ANALYSIS,
    "portfolio": TaskKind.PORTFOLIO_PROJECT,
    "test": TaskKind.TEST_EXAM,
}

#: So'z boshlari (normalize() dan keyin, kichik harf; oxirida bo'sh joy bo'lsa — butun so'z). Tartib muhim
#: emas; ball — mos so'zlar soni.
KEYWORDS: dict[TaskKind, tuple[str, ...]] = {
    TaskKind.LINGUISTICS: (
        "so'z turkum",
        "ot ",
        "fe'l",
        "sifat",
        "olmosh",
        "ravish",
        "son ",
        "imlo",
        "grammatik",
        "morfolog",
        "sintaksis",
        "fonetik",
        "leksik",
        "qo'shimcha",
        "affiks",
        "gap bo'lak",
        "ega ",
        "kesim",
        "undosh",
        "unli",
        "bo'g'in",
        "tinish belgi",
        "ona tili qoida",
        "so'z yasal",
    ),
    TaskKind.METHODOLOGY: (
        "metod",
        "usul",
        "yondashuv",
        "pedagog",
        "o'qitish",
        "interfaol",
        "faollik",
        "motivats",
        "tabaqalash",
        "sinfni boshqar",
        "texnologiya",
        "strategiya",
    ),
    TaskKind.LESSON_PLAN: (
        "dars reja",
        "dars ishlanma",
        "konspekt",
        "dars bosqich",
        "dars maqsad",
        "reja tuz",
    ),
    TaskKind.TEST_EXAM: (
        "test",
        "savol tuz",
        "mashq tuz",
        "topshiriq tuz",
        "imtihon",
        "nazorat ish",
        "variant",
    ),
    TaskKind.VIDEO_ANALYSIS: ("video", "transkrip", "yozib olingan dars", "kuzatuv xarita"),
    TaskKind.RESEARCH: ("tadqiqot", "ilmiy", "maqola", "adabiyot", "dissertats", "gipotez", "manbalar"),
    TaskKind.PORTFOLIO_PROJECT: ("portfolio", "loyiha", "refleksiya", "amaliyot hisobot", "esse"),
}


@dataclass(frozen=True)
class Route:
    agents: tuple[TaskKind, ...]
    method: Literal["model", "keywords"]
    reason: str


def _agent(name: Any) -> TaskKind | None:
    if not isinstance(name, str):
        return None
    key = name.strip().lower()
    if key in _ALIASES:
        return _ALIASES[key]
    try:
        kind = TaskKind(key)
    except ValueError:
        return None
    return kind if kind in SPECIALISTS else None


def parse_route(data: dict[str, Any] | None) -> Route | None:
    """Orkestrator JSON javobi. Bironta ham to'g'ri agent bo'lmasa `None` (zaxira yo'naltirishga o'tiladi)."""
    if not data:
        return None
    raw = data.get("agentlar", data.get("agents"))
    if isinstance(raw, str):
        raw = [raw]
    if not isinstance(raw, list):
        return None
    agents: list[TaskKind] = []
    for name in raw:
        kind = _agent(name)
        if kind is not None and kind not in agents:
            agents.append(kind)
    if not agents:
        return None
    reason = as_text(data.get("sabab", data.get("reason"))) or "orkestrator sabab ko'rsatmadi"
    return Route(tuple(agents[:MAX_AGENTS]), "model", reason[:300])


#: Teng ball bo'lsa: aniq vazifa turi (dars rejasi, test...) umumiy sohadan (til, metodika) oldin keladi.
#: Jonli sinovda "dars rejasi ... interfaol usul" savoli tenglikda metodikaga ketgan edi.
_TIE_ORDER: tuple[TaskKind, ...] = (
    TaskKind.LESSON_PLAN,
    TaskKind.TEST_EXAM,
    TaskKind.VIDEO_ANALYSIS,
    TaskKind.RESEARCH,
    TaskKind.PORTFOLIO_PROJECT,
    TaskKind.LINGUISTICS,
    TaskKind.METHODOLOGY,
)


def keyword_route(question: str, note: str) -> Route:
    """Deterministik zaxira: kalit so'z ballari bo'yicha 1-2 agent (ko'p so'zli ibora — 2 ball, bitta so'z —
    1 ball). Hech narsa topilmasa — metodika."""
    text = " " + re.sub(r"[^\w']+", " ", normalize(question)) + " "
    scored: list[tuple[int, int, TaskKind, list[str]]] = []
    for kind in SPECIALISTS:
        hits = [word.strip() for word in KEYWORDS[kind] if f" {word}" in text]
        if hits:
            score = sum(2 if " " in hit else 1 for hit in hits)
            scored.append((-score, _TIE_ORDER.index(kind), kind, hits))
    scored.sort(key=lambda item: item[:2])
    if not scored:
        return Route((DEFAULT_AGENT,), "keywords", f"{note}; kalit so'z topilmadi — standart agent")
    chosen = scored[:MAX_AGENTS]
    matched = "; ".join(f"{kind.value}: {', '.join(hits[:3])}" for _, _, kind, hits in chosen)
    return Route(tuple(kind for _, _, kind, _ in chosen), "keywords", f"{note}; kalit so'zlar — {matched}")
