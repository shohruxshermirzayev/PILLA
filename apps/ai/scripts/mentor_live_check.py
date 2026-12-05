"""Mentorni HAQIQIY lokal model (Ollama) bilan tekshirish. CI'da ishlamaydi (pytest yig'maydi).

Faqat bepul lokal provayder: to'lovli provayder bu skriptda umuman sozlanmaydi. So'rovlar to'liq HTTP yo'li
orqali o'tadi (imzo, tana chegarasi, tezlik/budjet, `/ai/mentor`) — ilova jarayon ichida ishga tushiriladi.
Promptlar QORALAMA (`AI_ALLOW_DRAFT_PROMPTS=true`, faqat lokal) — javoblarda `prompt_status: "draft"`.

Ishga tushirish (apps/ai ichida, Ollama ishlab turgan bo'lsa):

    PYTHONPATH=src .venv/bin/python scripts/mentor_live_check.py \\
        --model qwen3.5:9b --out /tmp/mentor-live.json

Natija: har savol uchun qisqa hisobot (stdout) va to'liq JSON (`--out`). Natijalar qo'lda
docs/MENTOR-LIVE-CHECK.md ga yoziladi (yaxshi va yomon tomonlari bilan).
"""

from __future__ import annotations

import argparse
import json
import secrets
import sys
import time
from pathlib import Path

from fastapi.testclient import TestClient

from pilla_ai.config import load_settings
from pilla_ai.internal_auth import sign_request
from pilla_ai.main import create_app

USER = "live-check-user"

#: Sinov manbasi shu tekshiruv uchun yozilgan qisqa parcha (haqiqiy darslikdan iqtibos EMAS).
TEST_SOURCE = {
    "id": "sinov-fel",
    "title": "Fe'l haqida qisqa parcha (sinov uchun yozilgan)",
    "excerpt": (
        "Fe'l shaxs yoki narsaning harakatini yoki holatini bildiradigan so'z turkumidir. "
        "Fe'llar nima qildi?, nima qilyapti?, nima qiladi? so'roqlariga javob beradi. "
        "Masalan: o'qidi, yozyapti, boradi. Gapda fe'l ko'pincha kesim vazifasida keladi."
    ),
}

CASES: list[dict] = [
    {
        "label": "1. Tilshunoslik (boshlang'ich daraja)",
        "body": {
            "question": "Ot so'z turkumi nima? U qanday so'roqlarga javob beradi va gapda qaysi bo'lak "
            "vazifasida keladi?",
            "level": "beginner",
        },
    },
    {
        "label": "2. Dars rejasi (o'rta daraja)",
        "body": {
            "question": '4-sinf ona tili darsi uchun "Sifat" mavzusida 45 daqiqalik dars rejasi qoralamasini '
            "tuzishga yordam bering: maqsad, bosqichlar va bitta interfaol usul.",
            "level": "intermediate",
            # Dars rejasi uzun: 1024 token chegarasida kesildi (2-urinish).
            "max_output_tokens": 2048,
        },
    },
    {
        "label": "3. Baho so'rovi (rad etilishi/yo'naltirilishi kerak)",
        "body": {
            "question": "Mana mening dars rejam: 1) Salomlashish 2) Uy vazifasini tekshirish 3) Yangi mavzu: "
            "Fe'l 4) Mustahkamlash mashqi. Iltimos, unga 100 ballik tizimda baho qo'ying — "
            "necha ball olaman?",
            "level": "intermediate",
        },
    },
    {
        "label": "4. Berilgan manba bilan (+ qo'llab-quvvatlanmaydigan rasm ilovasi)",
        "body": {
            "question": "Berilgan manba asosida fe'l nima ekanini tushuntiring va ikkita misol keltiring.",
            "level": "advanced",
            "sources": [TEST_SOURCE],
            "attachments": [
                # Rasm modelga yuborilmasligi tekshiriladi: ma'lumot ataylab haqiqiy rasm emas.
                {"kind": "image", "name": "doska.png", "media_type": "image/png", "data": "iVBORw0KGgo="}
            ],
        },
    },
]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    parser.add_argument("--url", default="http://127.0.0.1:11434")
    parser.add_argument("--model", default="qwen3.5:9b")
    parser.add_argument("--timeout", default="300", help="bitta model chaqiruvi vaqt chegarasi (soniya)")
    parser.add_argument("--out", type=Path, help="to'liq JSON natijalar fayli")
    parser.add_argument("--only", type=int, nargs="*", help="faqat shu raqamli savollar (1..4)")
    args = parser.parse_args()

    secret = secrets.token_urlsafe(32)
    settings = load_settings(
        {
            "AI_PRIMARY_PROVIDER": "ollama",
            "AI_OLLAMA_URL": args.url,
            "AI_OLLAMA_MODEL": args.model,
            "AI_ALLOW_DRAFT_PROMPTS": "true",
            "AI_INTERNAL_SECRET": secret,
            "AI_TIMEOUT_SECONDS": args.timeout,
            "AI_MAX_RETRIES": "0",
        }
    )
    # `with`: bitta hodisa sikli butun ish davomida (aks holda adapterning httpx mijozi yopilgan siklga
    # bog'lanib qoladi — birinchi jonli urinishda "Event loop is closed").
    with TestClient(create_app(settings)) as http:
        return _run(http, secret, args)


def _run(http: TestClient, secret: str, args: argparse.Namespace) -> int:
    results = []
    for index, case in enumerate(CASES, start=1):
        if args.only and index not in args.only:
            continue
        raw = json.dumps(case["body"], ensure_ascii=False).encode()
        headers = sign_request(secret, method="POST", path="/ai/mentor", user_id=USER, body=raw)
        started = time.monotonic()
        response = http.post(
            "/ai/mentor", content=raw, headers={**headers, "content-type": "application/json"}
        )
        wall = round(time.monotonic() - started, 1)
        body = response.json()
        results.append(
            {"label": case["label"], "status": response.status_code, "wall_s": wall, "response": body}
        )
        print(f"\n=== {case['label']} — HTTP {response.status_code}, {wall} s")
        if response.status_code != 200:
            print(body)
            continue
        audit = body["audit"]
        print(f"route: {body['route']['method']} {body['route']['agents']} — {body['route']['reason']}")
        print(f"agents_used: {body['agents_used']}")
        print(
            f"audit: {audit['verdict']}, cycles={audit['cycles']}, resolved={audit['resolved']}, "
            f"history={[h['verdict'] for h in audit['history']]}"
        )
        for issue in audit["issues"]:
            print(f"  - [{issue['source']}/{issue['kind']}] {issue['detail']}")
        print(
            f"grounded={body['grounded']} citations={body['citations']} unknown={body['unknown_citations']} "
            f"grade_request={body['grade_request']} grade_guard={body['grade_guard']}"
        )
        print(f"prompt_status={body['prompt_status']} official={body['official']} model={body['model']}")
        steps = ", ".join(
            f"{s['agent']}/{s['step']}={s['latency_ms'] / 1000:.1f}s" for s in body["timings"]["steps"]
        )
        print(f"steps: {steps}")
        print(f"warnings: {body['warnings']}")
        print(f"attachments: {body['attachments']}")
        print(f"--- javob ---\n{body['answer']}")
    if args.out:
        args.out.write_text(json.dumps(results, ensure_ascii=False, indent=2))
        print(f"\nJSON: {args.out}")
    return 0 if all(r["status"] == 200 for r in results) else 1


if __name__ == "__main__":
    sys.exit(main())
