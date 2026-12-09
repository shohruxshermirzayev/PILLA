"""Karta to'lovi chekining dastlabki tekshiruvi (`POST /ai/payments/receipt-check`, receipts/).

Chek matni LOKAL OCR (tesseract / pdftotext) bilan olinadi va qoidalar bilan tahlil qilinadi;
tashqi model chaqirilmaydi.
Natija faqat ma'lumot va belgilar: to'lovni tasdiqlash yoki rad etish — Administrator qarori.
Testlarda OCR o'rniga soxta matn beruvchi ishlatiladi (tesseract o'rnatilmagan muhitda ham ishlaydi).
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from urllib.parse import urlencode

import pytest
from fastapi.testclient import TestClient

from pilla_ai.config import load_settings
from pilla_ai.internal_auth import sign_request
from pilla_ai.main import create_app
from pilla_ai.receipts.analyze import analyze_text
from pilla_ai.receipts.extract import image_too_large

SECRET = "sinov-ichki-sir-faqat-test-uchun-0123456789"
USER = "6f1c2a3e-1111-4222-8333-444455556666"
PATH = "/ai/payments/receipt-check"
ORDER_AT = datetime(2026, 12, 8, 9, 0, tzinfo=UTC)  # Toshkent: 14:00
NOW = datetime(2026, 12, 8, 9, 30, tzinfo=UTC)

UZ_OK = """
Click
O'tkazma muvaffaqiyatli bajarildi
Summa: 10 000 so'm
Komissiya: 0 so'm
Qabul qiluvchi karta: 4111 11** **** 1111
Jo'natuvchi karta: 8600 12** **** 3456
Sana: 08.12.2026 14:12
Tranzaksiya ID: 7781234567
"""

RU_OK = """
Перевод выполнен успешно
Сумма 10 000,00 сум
Получатель ****1111
Дата операции 2026-12-08 14:20:05
Номер транзакции: TRX-2026-ABC123
"""


def analyze(text: str, **over: object) -> dict:
    params: dict = {"expected_amount": 10000, "card_last4": "1111", "order_created_at": ORDER_AT, "now": NOW}
    params.update(over)
    return analyze_text(text, **params).as_dict()


# ----------------------------------------------------------------------------------------------------
# Tahlilchi (qoidalar).
# ----------------------------------------------------------------------------------------------------
def test_correct_receipt_uz() -> None:
    result = analyze(UZ_OK)
    assert result["verdict"] == "ok"
    assert result["flags"] == []
    assert result["amount_uzs"] == 10000
    assert result["txn_id"] == "7781234567"
    assert result["recipient_last4"] == "1111"
    assert result["success"] is True
    assert result["paid_at"] == "2026-12-08T09:12:00Z"
    assert result["engine"] == "ocr-rules-v1"
    assert "10 000" in result["summary"]


def test_correct_receipt_ru_decimal_amount() -> None:
    result = analyze(RU_OK)
    assert result["verdict"] == "ok", result
    assert result["amount_uzs"] == 10000
    assert result["txn_id"] == "TRX-2026-ABC123"
    assert result["paid_at"] == "2026-12-08T09:20:05Z"


def test_wrong_amount_is_flagged() -> None:
    result = analyze(UZ_OK.replace("Summa: 10 000 so'm", "Summa: 1 000 so'm"))
    assert result["verdict"] == "suspicious"
    assert "amount_mismatch" in result["flags"]
    assert result["amount_uzs"] == 1000


def test_missing_amount_and_txn() -> None:
    text = (
        "O'tkazma muvaffaqiyatli bajarildi\nQabul qiluvchi: **** 1111\n"
        "Sana: 08.12.2026 14:12\nRahmat, yana keling"
    )
    result = analyze(text)
    assert result["verdict"] == "suspicious"
    assert {"amount_missing", "txn_missing"} <= set(result["flags"])


def test_unreadable_receipt() -> None:
    for text in ("", "   \n  ", "@@ ## ~~ ..", None):
        result = analyze(text)  # type: ignore[arg-type]
        assert result["verdict"] == "unreadable"
        assert result["flags"] == ["unreadable"]
        assert result["amount_uzs"] is None and result["txn_id"] is None


def test_failed_status_is_flagged() -> None:
    result = analyze(UZ_OK.replace("O'tkazma muvaffaqiyatli bajarildi", "O'tkazma rad etildi"))
    assert result["success"] is False
    assert "no_success_status" in result["flags"]
    result = analyze(UZ_OK.replace("O'tkazma muvaffaqiyatli bajarildi", "O'tkazma"))
    assert result["success"] is None
    assert "no_success_status" in result["flags"]


def test_date_before_order_and_in_future() -> None:
    old = analyze(UZ_OK.replace("08.12.2026 14:12", "01.11.2026 10:00"))
    assert "date_before_order" in old["flags"]
    future = analyze(UZ_OK.replace("08.12.2026 14:12", "09.12.2026 10:00"))
    assert "date_in_future" in future["flags"]
    missing = analyze(UZ_OK.replace("Sana: 08.12.2026 14:12", ""))
    assert "date_missing" in missing["flags"]


def test_recipient_mismatch_and_unverified() -> None:
    other = analyze(UZ_OK.replace("4111 11** **** 1111", "5614 68** **** 2222"))
    assert "recipient_mismatch" in other["flags"]
    assert other["verdict"] == "suspicious"
    # Karta umuman ko'rinmasa — faqat yumshoq belgi (qabul qiluvchi aniqlanmadi).
    none = analyze("\n".join(line for line in UZ_OK.splitlines() if "karta" not in line))
    assert "recipient_unverified" in none["flags"]
    assert none["verdict"] == "ok"  # yumshoq belgi: Admin baribir bankda tekshiradi


def test_summary_never_contains_full_card_numbers_or_raw_text() -> None:
    text = UZ_OK + "\nTo'liq karta 4111111111111111\nTelefon +998 90 123 45 67"
    result = analyze(text)
    joined = str(result)
    assert "4111111111111111" not in joined
    assert "123 45 67" not in joined
    assert "Jo'natuvchi" not in result["summary"]


def test_image_dimension_guard() -> None:
    png = (
        b"\x89PNG\r\n\x1a\n"
        + b"\x00\x00\x00\rIHDR"
        + (20000).to_bytes(4, "big")
        + (20000).to_bytes(4, "big")
        + b"\x08\x02"
    )
    assert image_too_large(png, "image/png") is True
    small = (
        b"\x89PNG\r\n\x1a\n"
        + b"\x00\x00\x00\rIHDR"
        + (1080).to_bytes(4, "big")
        + (2400).to_bytes(4, "big")
        + b"\x08\x02"
    )
    assert image_too_large(small, "image/png") is False


# ----------------------------------------------------------------------------------------------------
# Manzil.
# ----------------------------------------------------------------------------------------------------
PNG_BYTES = (
    b"\x89PNG\r\n\x1a\n"
    + b"\x00\x00\x00\rIHDR"
    + (100).to_bytes(4, "big")
    + (100).to_bytes(4, "big")
    + b"\x08\x02"
    + b"0" * 64
)


def client(text: str | None, **env: str) -> TestClient:
    app = create_app(load_settings({"AI_INTERNAL_SECRET": SECRET, **env}))
    app.state.receipt_extractor = lambda data, mime: text
    return TestClient(app)


def query(**over: str) -> str:
    params = {
        "mime": "image/png",
        "expected_amount": "10000",
        "card_last4": "1111",
        "order_created_at": "2026-12-08T09:00:00Z",
    }
    params.update(over)
    return urlencode(params)


def post(c: TestClient, body: bytes, q: str, *, signed: bool = True):
    headers = (
        sign_request(SECRET, method="POST", path=PATH, user_id=USER, body=body, query=q) if signed else {}
    )
    return c.post(
        f"{PATH}?{q}", content=body, headers={**headers, "content-type": "application/octet-stream"}
    )


def test_endpoint_requires_signature() -> None:
    response = post(client(UZ_OK), PNG_BYTES, query(), signed=False)
    assert response.status_code == 401


def test_endpoint_returns_only_extracted_fields(monkeypatch: pytest.MonkeyPatch) -> None:
    fixed = datetime(2026, 12, 8, 9, 30, tzinfo=UTC)
    monkeypatch.setattr("pilla_ai.receipts.endpoint.utcnow", lambda: fixed)
    response = post(client(UZ_OK), PNG_BYTES, query())
    assert response.status_code == 200
    body = response.json()
    assert set(body) == {
        "verdict",
        "amount_uzs",
        "paid_at",
        "txn_id",
        "recipient_last4",
        "success",
        "flags",
        "summary",
        "engine",
    }
    assert body["verdict"] == "ok"
    assert "8600" not in response.text  # jo'natuvchi kartasi javobda yo'q


def test_endpoint_unreadable_when_extractor_fails() -> None:
    response = post(client(None), PNG_BYTES, query())
    assert response.status_code == 200
    assert response.json()["verdict"] == "unreadable"


def test_endpoint_validates_parameters_and_signature_bytes() -> None:
    c = client(UZ_OK)
    assert post(c, PNG_BYTES, query(mime="image/gif")).status_code == 422
    assert post(c, PNG_BYTES, query(expected_amount="0")).status_code == 422
    assert post(c, PNG_BYTES, query(card_last4="11a1")).status_code == 422
    # PNG deb e'lon qilingan, lekin baytlar PDF.
    assert post(c, b"%PDF-1.7\n" + b"0" * 64, query()).status_code == 422
    assert post(c, b"", query()).status_code == 422


def test_receipt_path_allows_larger_body_than_default() -> None:
    c = client(UZ_OK, AI_MAX_BODY_BYTES="1024")
    big = PNG_BYTES + b"0" * 4096
    assert post(c, big, query()).status_code == 200
    # Boshqa manzillarda umumiy chegara amal qiladi.
    headers = sign_request(SECRET, method="POST", path="/ai/mentor", user_id=USER, body=big)
    assert c.post("/ai/mentor", content=big, headers=headers).status_code == 413
    # Chek chegarasi (5 MB + zaxira) dan katta — 413.
    huge = PNG_BYTES + b"0" * (6 * 1024 * 1024)
    assert post(c, huge, query()).status_code == 413


def test_txn_reported_only_in_safe_format() -> None:
    result = analyze(UZ_OK.replace("Tranzaksiya ID: 7781234567", "Tranzaksiya ID: 77812<script>"))
    assert result["txn_id"] in (None, "77812")


def test_order_created_with_small_clock_skew_is_tolerated() -> None:
    text = UZ_OK.replace("08.12.2026 14:12", "08.12.2026 13:55")  # buyurtmadan 5 daqiqa oldin (soat farqi)
    assert "date_before_order" not in analyze(text)["flags"]
    early = UZ_OK.replace("08.12.2026 14:12", "08.12.2026 12:00")
    assert "date_before_order" in analyze(early, order_created_at=ORDER_AT)["flags"]
    assert NOW - ORDER_AT == timedelta(minutes=30)


def _jpeg(*segments: bytes) -> bytes:
    return b"\xff\xd8" + b"".join(segments) + b"\xff\xd9"


def _sof(width: int, height: int) -> bytes:
    return (
        b"\xff\xc0\x00\x11\x08" + height.to_bytes(2, "big") + width.to_bytes(2, "big") + b"\x03" + b"\x00" * 9
    )


def test_image_guard_fails_closed() -> None:
    app0 = b"\xff\xe0\x00\x10" + b"JFIF\x00" + b"\x00" * 9
    # Oddiy JPEG: o'lcham o'qiladi.
    assert image_too_large(_jpeg(app0, _sof(1080, 2400)), "image/jpeg") is False
    assert image_too_large(_jpeg(app0, _sof(20000, 20000)), "image/jpeg") is True
    # 0xFF to'ldiruvchi baytlar va mustaqil markerlar (RST) — libjpeg kabi o'tkazib yuboriladi.
    assert (
        image_too_large(_jpeg(app0, b"\xff\xff\xff", b"\xff\xd0", _sof(20000, 20000)), "image/jpeg") is True
    )
    # SOF topilmadi yoki sarlavha buzuq — katta deb hisoblanadi (OCR ishlamaydi).
    assert image_too_large(_jpeg(app0), "image/jpeg") is True
    assert image_too_large(b"\xff\xd8\xff\xe0\x00", "image/jpeg") is True
    assert image_too_large(b"\x89PNG\r\n\x1a\n" + b"\x00" * 20, "image/png") is True
    assert image_too_large(b"%PDF-1.7", "image/gif") is True
