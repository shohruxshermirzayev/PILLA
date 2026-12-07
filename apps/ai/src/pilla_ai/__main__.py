"""Xizmatni ishga tushirish: `python -m pilla_ai` (PYTHONPATH=src).

Sozlama noto'g'ri bo'lsa xizmat tushunarli xato bilan to'xtaydi. Server dasturi nomi javob
sarlavhalarida oshkor qilinmaydi.
"""

from __future__ import annotations

import os
import sys

import uvicorn

from .config import SettingsError, load_settings
from .logjson import uvicorn_log_config
from .main import create_app


def main() -> None:
    try:
        settings = load_settings()
    except SettingsError as error:
        print(f"[pilla-ai] {error}. Namuna: repozitoriy ildizidagi .env.example.", file=sys.stderr)
        raise SystemExit(1) from None
    uvicorn.run(
        create_app(settings),
        host=os.environ.get("AI_HOST", "127.0.0.1"),
        port=int(os.environ.get("AI_PORT", "8000")),
        server_header=False,
        access_log=False,
        # Konteynerda `LOG_FORMAT=json`: bitta qatorli JSON jurnal (logjson.py).
        **({"log_config": uvicorn_log_config()} if os.environ.get("LOG_FORMAT") == "json" else {}),
    )


if __name__ == "__main__":
    main()
