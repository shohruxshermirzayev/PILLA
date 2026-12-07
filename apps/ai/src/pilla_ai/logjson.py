"""Tuzilgan (JSON) jurnal: `LOG_FORMAT=json` bo'lganda (konteynerda yoqilgan, apps/ai/Dockerfile).

Har bir yozuv bitta qatorli JSON: `{"ts":…,"level":"error","service":"ai","logger":…,"msg":…}`.
Savol matni, kalitlar va foydalanuvchi ma'lumoti jurnalga yozilmaydi (bu kod bo'ylab qoida); bu yerda faqat
ko'rinish o'zgaradi. Xato izi (traceback) o'rniga faqat istisno turi: uning matnida shaxsiy ma'lumot
bo'lishi mumkin.
"""

from __future__ import annotations

import json
import logging
from datetime import UTC, datetime


class JsonFormatter(logging.Formatter):
    def __init__(self, service: str = "ai") -> None:
        super().__init__()
        self.service = service

    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "ts": datetime.fromtimestamp(record.created, UTC).isoformat().replace("+00:00", "Z"),
            "level": record.levelname.lower(),
            "service": self.service,
            "logger": record.name,
            "msg": record.getMessage(),
        }
        if record.exc_info and record.exc_info[0] is not None:
            payload["exc_type"] = record.exc_info[0].__name__
        return json.dumps(payload, ensure_ascii=False)


def uvicorn_log_config(level: str = "INFO") -> dict:
    """uvicorn `log_config`: ilova va uvicorn jurnallari bir xil JSON ko'rinishida (kirish jurnali o'chiq)."""
    return {
        "version": 1,
        "disable_existing_loggers": False,
        "formatters": {"json": {"()": "pilla_ai.logjson.JsonFormatter"}},
        "handlers": {
            "stderr": {"class": "logging.StreamHandler", "formatter": "json", "stream": "ext://sys.stderr"}
        },
        "root": {"handlers": ["stderr"], "level": level},
        "loggers": {
            "uvicorn": {"handlers": ["stderr"], "level": level, "propagate": False},
            "uvicorn.error": {"handlers": ["stderr"], "level": level, "propagate": False},
            "uvicorn.access": {"handlers": [], "level": "WARNING", "propagate": False},
        },
    }
