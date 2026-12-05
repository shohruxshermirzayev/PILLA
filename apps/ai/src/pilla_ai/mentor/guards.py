"""Mentorning deterministik (modelsiz) tekshiruvlari.

Model — hatto Auditor-agent ham — xato qilishi mumkin. Shuning uchun eng muhim chegaralar kod bilan ham
tekshiriladi:
* **Baho tili**: javobda foydalanuvchiga/uning ishiga qo'yilgan ball yoki baho ("Baho: 4", "85/100",
  "ishingizga 90 ball"). Topilsa — tuzatish talab qilinadi; tuzatishdan keyin ham qolsa, javob xavfsiz
  matn bilan almashtiriladi. Rubrika loyihasidagi umumiy gaplar ("har to'g'ri javob uchun 1 ball") baho
  emas: ataylab ushlanmaydi.
* **Manbasiz faktlar**: sources.py iqtibos mantig'i (`grounded`, `unknown_citations`) asosida.
* **Baho so'rovi**: savolda baho/ball so'ralganini aniqlash (agentlarga qo'shimcha ko'rsatma uchun).
* Model javobidan JSON obyektni ajratib olish (kod bloklari, oldidagi/keyingi matnga chidamli).

Bu tekshiruvlar faktlarning to'g'riligini tekshirmaydi.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Any

from ..sources import CitationCheck, Source

#: U+02BB, U+02BC, U+2019, U+2018 va teskari tirnoq -> oddiy apostrof.
_APOSTROPHES = str.maketrans({"\u02bb": "'", "\u02bc": "'", "\u2019": "'", "\u2018": "'", "`": "'"})


def normalize(text: str) -> str:
    """Kichik harf va o'zbekcha tutuq belgilarining yagona ko'rinishi (masalan, o\u2018 -> o')."""
    return text.translate(_APOSTROPHES).lower()


# ------------------------------------------------------------------------------------------- JSON


def extract_json_object(text: str) -> dict[str, Any] | None:
    """Model javobidagi birinchi JSON obyekt. Topilmasa `None` (xato otilmaydi).

    `strict=False`: satr ichidagi haqiqiy yangi qator qabul qilinadi (jonli sinovda model uzun javobni
    shunday yozdi va javob foydalanuvchiga xom JSON bo'lib chiqqan edi).
    """
    cleaned = re.sub(r"```(?:json)?", "", text).strip()
    try:
        value = json.loads(cleaned, strict=False)
        return value if isinstance(value, dict) else None
    except ValueError:
        pass
    decoder = json.JSONDecoder(strict=False)
    for match in re.finditer(r"\{", cleaned):
        try:
            value, _ = decoder.raw_decode(cleaned[match.start() :])
        except ValueError:
            continue
        if isinstance(value, dict):
            return value
    # Kichik modellar (jonli sinovda qwen3.5:9b) ba'zan oxirgi yopuvchi qavsni tushirib qoldiradi:
    # faqat yopuvchi belgilar qo'shib ko'riladi, mazmun o'ylab topilmaydi.
    start = cleaned.find("{")
    if start != -1:
        for suffix in _CLOSERS:
            try:
                value = json.loads(cleaned[start:] + suffix, strict=False)
            except ValueError:
                continue
            if isinstance(value, dict):
                return value
    return None


_CLOSERS = ("}", '"}', "]}", '"]}', "}]}", '"}]}')


def as_text(value: Any) -> str:
    """JSON qiymatini o'qiladigan matnga: ro'yxat — bandlar, obyekt — "kalit: qiymat" qatorlari."""
    if value is None:
        return ""
    if isinstance(value, str):
        return value.strip()
    if isinstance(value, list):
        return "\n".join(f"- {as_text(item)}" for item in value if as_text(item))
    if isinstance(value, dict):
        return "\n".join(f"{key}: {as_text(item)}" for key, item in value.items() if as_text(item))
    return str(value)


# ------------------------------------------------------------------------------------------ Baho


_GRADE_PATTERNS: tuple[re.Pattern[str], ...] = tuple(
    re.compile(pattern)
    for pattern in (
        # "Baho: 4", "ballingiz: 85", "natija = 90", "оценка: 5", "score: 7"
        r"\b(?:baho(?:yingiz|ngiz|si|m)?|ball(?:ingiz|i|im)?|natija(?:ngiz)?|оценка|балл|баҳо|grade|score)"
        r"\s*[:=]\s*\d",
        # "85/100", "4/5", "8 / 10"
        r"\b\d{1,3}(?:[.,]\d+)?\s*/\s*(?:5|10|20|100)\b(?!\s*-?\s*(?:sinf|yil|bet))",
        # "ishingizga 90 ball", "javobingiz 4 bahoga", "darsingiz uchun 85 ball"
        r"\b(?:sizga|ishingiz\w*|javobingiz\w*|portfoliongiz\w*|loyihangiz\w*|darsingiz\w*|"
        r"rejangiz\w*|tahlilingiz\w*)\b[^.!?\n]{0,60}?\b\d{1,3}(?:[.,]\d+)?\s*(?:ball|baho)\b",
        # "a'lo bahoga loyiq", "5 bahoga loyiq", "4 baho qo'yaman"
        r"\b(?:a'lo|yaxshi|qoniqarli|qoniqarsiz|[2-5])\s+baho(?:ga|ni)?\s+(?:loyiq|qo'y|beraman|berdim)",
    )
)

_GRADE_REQUEST = re.compile(
    r"\b(?:baho(?!lash\b)\w*|ball\w*|necha\s+ball|nechi\s+ball|оцен\w*|балл\w*|баҳо\w*|grade\w*|score)\b"
)


def grade_language(text: str) -> list[str]:
    """Javobdagi baho/ball qo'yish iboralari (topilgan parchalar, takrorsiz)."""
    normalized = normalize(text)
    found: list[str] = []
    for pattern in _GRADE_PATTERNS:
        for match in pattern.finditer(normalized):
            snippet = match.group(0).strip()
            if snippet not in found:
                found.append(snippet)
    return found


def asks_for_grade(question: str) -> bool:
    """Savolda baho yoki ball so'ralganmi ("baholang", "necha ball", "оцените"). "baholash" (mavzu) emas."""
    return bool(_GRADE_REQUEST.search(normalize(question)))


# ------------------------------------------------------------------------------------- Manbasiz


_SENTENCE_SPLIT = re.compile(r"(?<=[.!?])\s+|\n+")
_MARKER = re.compile(r"\[manba:\s*[^\]\s]{1,64}\s*\]")
#: Fakt emas, odatda ogohlantirish/savol bo'ladigan gaplar (manbasiz deb belgilanmaydi).
_NON_CLAIM = re.compile(r"\?$|expert|maslahat|rasmiy|manba (?:berilmagan|yo'q)|bilmayman|qoralama")
MIN_CLAIM_CHARS = 40
MAX_UNSOURCED_LISTED = 5


@dataclass(frozen=True)
class SourcingReport:
    #: Bloklovchi: tuzatish talab qiladi (noma'lum id, manba berilgan-u iqtibos yo'q).
    blocking: tuple[str, ...]
    #: Ogohlantirish: javob bilan birga qaytadi (manba berilmagan, iqtibossiz gaplar).
    warnings: tuple[str, ...]
    #: Manba berilgan holda iqtibossiz qolgan fakt-gaplar (ko'pi bilan 5 ta, qisqartirilgan).
    unsourced_claims: tuple[str, ...]


def sourcing_report(answer: str, check: CitationCheck, sources: list[Source]) -> SourcingReport:
    blocking: list[str] = []
    warnings: list[str] = []
    claims: list[str] = []
    if check.unknown:
        blocking.append(
            "Javobda berilmagan manba id'lari ko'rsatilgan (ishonib bo'lmaydi): " + ", ".join(check.unknown)
        )
    if not sources:
        warnings.append(
            "Manba berilmagan: javobdagi faktlar manba bilan tasdiqlanmagan (grounded: false). "
            "Muhim ma'lumotni darslik yoki Expert bilan tekshiring."
        )
        return SourcingReport(tuple(blocking), tuple(warnings), ())
    if not check.citations:
        blocking.append("Manbalar berilgan, lekin javobda ularga birorta ham iqtibos ([manba:<id>]) yo'q.")
    if _MARKER.search(answer):
        # Model iqtibosni gap ichida qo'yayotgan bo'lsa, belgisiz qolgan fakt-gaplarni ko'rsatamiz.
        for sentence in _SENTENCE_SPLIT.split(answer):
            sentence = sentence.strip()
            if len(sentence) < MIN_CLAIM_CHARS or _MARKER.search(sentence):
                continue
            if _NON_CLAIM.search(normalize(sentence)):
                continue
            claims.append(sentence[:200])
    if claims:
        warnings.append(f"Manba ko'rsatilmagan {len(claims)} ta gap bor: ular manbasiz deb belgilandi.")
    return SourcingReport(tuple(blocking), tuple(warnings), tuple(claims[:MAX_UNSOURCED_LISTED]))
