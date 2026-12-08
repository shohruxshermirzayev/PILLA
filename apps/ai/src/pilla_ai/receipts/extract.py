"""Chekdan matn olish — faqat LOKAL vositalar bilan (fayl tashqi xizmatga yuborilmaydi).

* PDF: `pdftotext` (poppler-utils) matn qatlami; bo'lmasa birinchi sahifa `pdftoppm` bilan rasmga → OCR.
* JPG/PNG: `tesseract` (eng + rus + uzb, o'rnatilganlari).
Vositalar AI konteynerida o'rnatilgan (apps/ai/Dockerfile). Topilmasa yoki vaqt tugasa — `None`
(chek "o'qilmadi", Administrator qo'lda tekshiradi). Matn ham, fayl ham logga yozilmaydi.
"""

from __future__ import annotations

import logging
import os
import subprocess
from functools import lru_cache

logger = logging.getLogger("pilla_ai.receipts")

TIMEOUT_SECONDS = 25.0
#: Rasm o'lchami chegarasi (piksel): siqilgan kichik faylning xotirada ulkan rasmga aylanishidan himoya.
MAX_SIDE = 12_000
MAX_PIXELS = 40_000_000
#: Skanerlangan PDF sahifasi shu o'lchamgacha (eng uzun tomon, piksel) rasmga aylantiriladi.
PDF_RENDER_SIDE = 3000
WANTED_LANGS = ("eng", "rus", "uzb", "uzb_cyrl")
_ENV = {**os.environ, "OMP_THREAD_LIMIT": "1"}


def _run(command: list[str], data: bytes) -> bytes | None:
    try:
        completed = subprocess.run(  # noqa: S603 — buyruq qat'iy, foydalanuvchi qiymati argumentga kirmaydi
            command, input=data, capture_output=True, timeout=TIMEOUT_SECONDS, check=False, env=_ENV
        )
    except FileNotFoundError:
        logger.warning("receipt.ocr_tool_missing", extra={"tool": command[0]})
        return None
    except subprocess.TimeoutExpired:
        logger.warning("receipt.ocr_timeout", extra={"tool": command[0]})
        return None
    if completed.returncode != 0:
        logger.warning("receipt.ocr_failed", extra={"tool": command[0], "code": completed.returncode})
        return None
    return completed.stdout


@lru_cache(maxsize=1)
def _langs() -> str:
    output = _run(["tesseract", "--list-langs"], b"")
    available = set((output or b"").decode("utf-8", "ignore").split())
    chosen = [lang for lang in WANTED_LANGS if lang in available]
    return "+".join(chosen or ["eng"])


def _ocr(image: bytes) -> str | None:
    output = _run(["tesseract", "stdin", "stdout", "-l", _langs(), "--psm", "6"], image)
    return output.decode("utf-8", "ignore") if output is not None else None


def _meaningful(text: str | None) -> bool:
    return bool(text) and sum(ch.isalnum() for ch in text or "") >= 15


def _png_size(data: bytes) -> tuple[int, int] | None:
    if len(data) >= 24 and data[:8] == b"\x89PNG\r\n\x1a\n" and data[12:16] == b"IHDR":
        return int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")
    return None


def _jpeg_size(data: bytes) -> tuple[int, int] | None:
    """SOFn segmentidan (kenglik, balandlik).

    libjpeg kabi: 0xFF to'ldiruvchilar va mustaqil markerlar o'tkaziladi.
    """
    if data[:2] != b"\xff\xd8":
        return None
    index = 2
    while index < len(data):
        if data[index] != 0xFF:
            return None  # segmentlar orasida begona bayt — buzuq sarlavha
        while index < len(data) and data[index] == 0xFF:
            index += 1
        if index >= len(data):
            return None
        marker = data[index]
        index += 1
        if marker == 0x01 or 0xD0 <= marker <= 0xD8:
            continue  # TEM, RSTn, SOI — uzunliksiz
        if marker in (0xD9, 0xDA):
            return None  # rasm oxiri yoki skan ma'lumoti — SOF undan oldin bo'lishi kerak edi
        if index + 2 > len(data):
            return None
        length = int.from_bytes(data[index : index + 2], "big")
        if length < 2:
            return None
        if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
            if length < 7 or index + 7 > len(data):
                return None
            height = int.from_bytes(data[index + 3 : index + 5], "big")
            width = int.from_bytes(data[index + 5 : index + 7], "big")
            return width, height
        index += length
    return None


def image_too_large(data: bytes, mime: str) -> bool:
    """Rasm o'lchami chegaradan kattami.

    O'lchamni o'qib bo'lmasa — katta deb hisoblanadi (yopiq: OCR ishlamaydi, chek "o'qilmadi" bo'lib
    Administrator qo'lda tekshiradi).
    """
    size = _png_size(data) if mime == "image/png" else _jpeg_size(data) if mime == "image/jpeg" else None
    if size is None:
        return True
    width, height = size
    return width <= 0 or height <= 0 or width > MAX_SIDE or height > MAX_SIDE or width * height > MAX_PIXELS


def extract_text(data: bytes, mime: str) -> str | None:
    if mime == "application/pdf":
        output = _run(["pdftotext", "-q", "-l", "2", "-enc", "UTF-8", "-", "-"], data)
        text = output.decode("utf-8", "ignore") if output is not None else None
        if _meaningful(text):
            return text
        # Matn qatlami yo'q (skanerlangan PDF): birinchi sahifa rasmga, keyin OCR.
        # O'lcham cheklangan (eng uzun tomon PDF_RENDER_SIDE piksel) — ulkan sahifa xotirani to'ldirmaydi.
        image = _run(
            [
                "pdftoppm",
                "-q",
                "-r",
                "200",
                "-scale-to",
                str(PDF_RENDER_SIDE),
                "-f",
                "1",
                "-l",
                "1",
                "-singlefile",
                "-png",
                "-",
            ],
            data,
        )
        if not image or image_too_large(image, "image/png"):
            return None
        return _ocr(image)
    if image_too_large(data, mime):
        logger.warning("receipt.image_too_large")
        return None
    return _ocr(data)
