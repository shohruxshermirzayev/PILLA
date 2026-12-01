# ruff: noqa: E501  (rasmiy hujjat fixture qatorlari o'zgartirilmasdan keltirilgan)
"""Adapterlarning rasmiy hujjatga muvofiqligi (AI-08). Jonli so'rov YO'Q.

Fixture manbalari (2026-12-01 da o'qilgan rasmiy sahifalar):
* Claude: platform.claude.com/docs/en/api/messages (javob namunasi), .../build-with-claude/streaming (SSE
  ketma-ketligi, `ping`, `error` hodisasi), .../api/errors (xato jadvali).
* OpenAI: developers.openai.com/api/reference/resources/chat (+ streaming-events, guides/error-codes).
  Hujjatda to'liq JSON namunasi topilmadi (faqat birinchi chunk va maydon tavsiflari): qolgan fixture'lar
  FAQAT hujjatda nomi keltirilgan maydonlardan tuzilgan va shunday belgilangan.
* Gemini: aistudio.google.com/api-reference/generate-content (endpoint yo'li, maydon va finishReason
  nomlari). generateContent uchun so'rov/javob/SSE JSON namunasi va `x-goog-api-key`, `alt=sse` ning aynan
  generateContent uchun ekani o'qilgan sahifalarda TASDIQLANMADI (hujjatda faqat Interactions API
  namunalari bor): bu adapter qismlari jonli sinovgacha "tasdiqlanmagan".
"""

from __future__ import annotations

import json
import threading
from collections.abc import Iterator
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

import httpx
import pytest

from pilla_ai.gateway import AllProvidersFailed, ProviderGateway
from pilla_ai.providers.base import (
    ChatMessage,
    FinishReason,
    GenerateRequest,
    StreamCompleted,
    TextDelta,
)
from pilla_ai.providers.claude import ClaudeProvider
from pilla_ai.providers.fake import FakeProvider, Reply
from pilla_ai.providers.gemini import GeminiProvider
from pilla_ai.providers.openai import OpenAIProvider

from .support.backends import API_KEY, BACKENDS, Backend

pytestmark = pytest.mark.anyio

REQUEST = GenerateRequest(
    system="Sen yordamchisan.",
    messages=(ChatMessage(role="user", content="Hello, world"),),
    max_output_tokens=1024,
)

# --------------------------------------------------------------------------------------- Claude

#: Rasmiy "Create a Message" javob namunasi (hujjatdagi hamma maydonlar bilan, o'zgartirilmagan).
CLAUDE_RESPONSE = {
    "id": "msg_013Zva2CMHLNnXjNJJKqJ2EF",
    "container": {
        "id": "container_011CpZohnwH4vuy7gazohgSP",
        "expires_at": "2019-12-27T18:11:19.117Z",
        "skills": [{"skill_id": "pdf", "type": "anthropic", "version": "latest"}],
    },
    "content": [{"citations": None, "text": "Hi! My name is Claude.", "type": "text"}],
    "diagnostics": None,
    "model": "claude-opus-5-5",
    "role": "assistant",
    "stop_details": None,
    "stop_reason": "end_turn",
    "stop_sequence": None,
    "type": "message",
    "usage": {
        "cache_creation": {"ephemeral_1h_input_tokens": 0, "ephemeral_5m_input_tokens": 0},
        "cache_creation_input_tokens": 2051,
        "cache_read_input_tokens": 2051,
        "inference_geo": "global",
        "input_tokens": 2095,
        "output_tokens": 503,
        "output_tokens_details": {"thinking_tokens": 0},
        "server_tool_use": {"web_fetch_requests": 2, "web_search_requests": 0},
        "service_tier": "standard",
        "speed": "standard",
    },
}

#: Rasmiy oqim namunasi (streaming sahifasi, "Basic streaming request" javobi), `ping` bilan.
CLAUDE_STREAM = """\
event: message_start
data: {"type": "message_start", "message": {"id": "msg_1nZdL29xx5MUA1yADyHTEsnR8uuvGzszyY", "type": "message", "role": "assistant", "content": [], "model": "claude-opus-5-5", "stop_reason": null, "stop_sequence": null, "usage": {"input_tokens": 25, "output_tokens": 1}}}

event: content_block_start
data: {"type": "content_block_start", "index": 0, "content_block": {"type": "text", "text": ""}}

event: ping
data: {"type": "ping"}

event: content_block_delta
data: {"type": "content_block_delta", "index": 0, "delta": {"type": "text_delta", "text": "Hello"}}

event: content_block_delta
data: {"type": "content_block_delta", "index": 0, "delta": {"type": "text_delta", "text": "!"}}

event: content_block_stop
data: {"type": "content_block_stop", "index": 0}

event: message_delta
data: {"type": "message_delta", "delta": {"stop_reason": "end_turn", "stop_sequence":null}, "usage": {"output_tokens": 15}}

event: message_stop
data: {"type": "message_stop"}

"""

#: Rasmiy `error` hodisasi (oqim ichida), streaming sahifasidan.
CLAUDE_STREAM_ERROR = """\
event: error
data: {"type": "error", "error": {"type": "overloaded_error", "message": "Overloaded"}}

"""


class _Captured:
    def __init__(self) -> None:
        self.headers: dict[str, str] = {}
        self.path = ""
        self.body: dict[str, Any] = {}


def _claude_server(status: int, content_type: str, payload: bytes) -> tuple[ThreadingHTTPServer, _Captured]:
    captured = _Captured()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args: Any) -> None:
            pass

        def do_POST(self) -> None:
            captured.path = self.path
            captured.headers = {k.lower(): v for k, v in self.headers.items()}
            captured.body = json.loads(self.rfile.read(int(self.headers.get("content-length", "0"))))
            self.send_response(status)
            self.send_header("content-type", content_type)
            self.send_header("content-length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, captured


@pytest.fixture
def claude_docs() -> Iterator[Any]:
    servers: list[ThreadingHTTPServer] = []

    def make(status: int, content_type: str, payload: bytes) -> tuple[ClaudeProvider, _Captured]:
        server, captured = _claude_server(status, content_type, payload)
        servers.append(server)
        provider = ClaudeProvider(
            API_KEY, timeout=2.0, base_url=f"http://127.0.0.1:{server.server_address[1]}"
        )
        return provider, captured

    yield make
    for server in servers:
        server.shutdown()
        server.server_close()


async def test_claude_sorov_hujjatdagi_shaklda_ketadi(claude_docs: Any) -> None:
    provider, seen = claude_docs(200, "application/json", json.dumps(CLAUDE_RESPONSE).encode())
    await provider.generate(REQUEST)
    assert seen.path == "/v1/messages"
    # Hujjat: model, max_tokens, messages[{role, content}], system (yuqori darajadagi parametr).
    assert seen.body == {
        "model": "claude-opus-5-5",
        "max_tokens": 1024,
        "messages": [{"role": "user", "content": "Hello, world"}],
        "system": "Sen yordamchisan.",
    }
    # Hujjat: `anthropic-version` sarlavhasi majburiy (SDK o'zi qo'yadi), content-type JSON.
    assert seen.headers.get("anthropic-version")
    assert seen.headers["content-type"].startswith("application/json")
    # Kalit faqat sarlavhada (hujjatda `x-api-key`; Messages namunasida `Authorization: Bearer`).
    in_header = seen.headers.get("x-api-key") or seen.headers.get("authorization", "").removeprefix("Bearer ")
    assert in_header == API_KEY
    assert API_KEY not in json.dumps(seen.body)


async def test_claude_rasmiy_javob_namunasi_togri_oqiladi(claude_docs: Any) -> None:
    provider, _ = claude_docs(200, "application/json", json.dumps(CLAUDE_RESPONSE).encode())
    result = await provider.generate(REQUEST)
    assert result.text == "Hi! My name is Claude."
    assert result.model == "claude-opus-5-5"
    assert result.finish_reason is FinishReason.STOP
    assert (result.usage.input_tokens, result.usage.output_tokens) == (2095, 503)


@pytest.mark.parametrize(
    ("stop_reason", "expected"),
    [
        ("end_turn", FinishReason.STOP),
        ("stop_sequence", FinishReason.STOP),
        ("max_tokens", FinishReason.LENGTH),
        ("model_context_window_exceeded", FinishReason.LENGTH),
        ("refusal", FinishReason.REFUSAL),
        ("tool_use", FinishReason.OTHER),
        ("pause_turn", FinishReason.OTHER),
    ],
)
async def test_claude_hujjatdagi_barcha_stop_reason_qiymatlari(
    claude_docs: Any, stop_reason: str, expected: FinishReason
) -> None:
    payload = {**CLAUDE_RESPONSE, "stop_reason": stop_reason}
    provider, _ = claude_docs(200, "application/json", json.dumps(payload).encode())
    assert (await provider.generate(REQUEST)).finish_reason is expected


async def test_claude_rasmiy_oqim_ketma_ketligi_ping_bilan(claude_docs: Any) -> None:
    provider, seen = claude_docs(200, "text/event-stream", CLAUDE_STREAM.encode())
    deltas: list[str] = []
    completed: list[StreamCompleted] = []
    async for event in provider.stream(REQUEST):
        if isinstance(event, TextDelta):
            deltas.append(event.text)
        else:
            completed.append(event)
    assert seen.body["stream"] is True
    assert deltas == ["Hello", "!"]
    (done,) = completed
    assert done.result.text == "Hello!"
    assert done.result.finish_reason is FinishReason.STOP
    assert done.result.usage.input_tokens == 25
    # Hujjat: message_delta dagi token soni jamlangan (kumulyativ).
    assert done.result.usage.output_tokens == 15


async def test_claude_oqim_ichidagi_error_hodisasi_provayder_xatosiga_aylanadi(claude_docs: Any) -> None:
    from pilla_ai.providers.base import ErrorKind, ProviderError

    provider, _ = claude_docs(200, "text/event-stream", CLAUDE_STREAM_ERROR.encode())
    with pytest.raises(ProviderError) as error:
        async for _ in provider.stream(REQUEST):
            pass
    # overloaded_error vaqtinchalik nosozlik: qayta urinish/zaxira mumkin; matn tashqariga chiqmaydi.
    assert error.value.kind is ErrorKind.UNAVAILABLE
    assert "Overloaded" not in str(error.value) + error.value.detail


# --------------------------------------------------------------------------------------- OpenAI

#: Hujjatdan (streaming-events) birinchi chunk, o'zgartirilmagan.
OPENAI_FIRST_CHUNK = json.loads(
    '{"id":"chatcmpl-123","object":"chat.completion.chunk","created":1694268190,"model":"gpt-6.2-astra",'
    ' "system_fingerprint": "fp_44709d6fcb", "choices":[{"index":0,"delta":{"role":"assistant","content":""},'
    '"logprobs":null,"finish_reason":null}],"obfuscation":"r4N7vQ2m"}'
)


def _openai_transport(seen: dict[str, Any], *, stream: bool) -> httpx.MockTransport:
    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["headers"] = dict(request.headers)
        seen["body"] = json.loads(request.content)
        if not stream:
            # Faqat hujjatda nomi keltirilgan maydonlar: choices[].message, finish_reason, usage.*, model.
            payload = {
                "object": "chat.completion",
                "model": "gpt-6.2-astra",
                "choices": [
                    {
                        "index": 0,
                        "message": {"role": "assistant", "content": "Hello!"},
                        "finish_reason": "stop",
                    }
                ],
                "usage": {"prompt_tokens": 19, "completion_tokens": 10, "total_tokens": 29},
            }
            return httpx.Response(200, json=payload)
        text_chunk = {
            **OPENAI_FIRST_CHUNK,
            "choices": [{"index": 0, "delta": {"content": "Hello"}, "finish_reason": None}],
        }
        stop_chunk = {**OPENAI_FIRST_CHUNK, "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}]}
        # Hujjat (include_usage): `data: [DONE]` dan oldin `choices` bo'sh va `usage` to'liq chunk.
        usage_chunk = {
            **OPENAI_FIRST_CHUNK,
            "choices": [],
            "usage": {"prompt_tokens": 19, "completion_tokens": 10, "total_tokens": 29},
        }
        lines = [OPENAI_FIRST_CHUNK, text_chunk, stop_chunk, usage_chunk]
        payload_text = "".join(f"data: {json.dumps(line)}\n\n" for line in lines) + "data: [DONE]\n\n"
        return httpx.Response(
            200, content=payload_text.encode(), headers={"content-type": "text/event-stream"}
        )

    return httpx.MockTransport(handler)


async def test_openai_sorov_hujjatdagi_shaklda_ketadi() -> None:
    seen: dict[str, Any] = {}
    provider = OpenAIProvider(API_KEY, model="gpt-sinov", transport=_openai_transport(seen, stream=False))
    result = await provider.generate(REQUEST)
    assert seen["url"] == "https://api.openai.com/v1/chat/completions"
    assert seen["headers"]["authorization"] == f"Bearer {API_KEY}"
    assert seen["headers"]["content-type"].startswith("application/json")
    # `system` roli chat completions'da hujjatlangan (yangi modellarda `developer` tavsiya qilinadi).
    assert seen["body"] == {
        "model": "gpt-sinov",
        "messages": [
            {"role": "system", "content": "Sen yordamchisan."},
            {"role": "user", "content": "Hello, world"},
        ],
        "max_completion_tokens": 1024,
    }
    assert API_KEY not in json.dumps(seen["body"])
    assert result.text == "Hello!"
    assert result.model == "gpt-6.2-astra"
    assert (result.usage.input_tokens, result.usage.output_tokens) == (19, 10)


async def test_openai_oqim_chunk_va_usage_chunk_hujjat_shaklida() -> None:
    seen: dict[str, Any] = {}
    provider = OpenAIProvider(API_KEY, model="gpt-sinov", transport=_openai_transport(seen, stream=True))
    deltas: list[str] = []
    completed: list[StreamCompleted] = []
    async for event in provider.stream(REQUEST):
        (deltas if isinstance(event, TextDelta) else completed).append(  # type: ignore[arg-type]
            event.text if isinstance(event, TextDelta) else event
        )
    assert seen["body"]["stream"] is True
    assert seen["body"]["stream_options"] == {"include_usage": True}
    assert deltas == ["Hello"]  # birinchi chunkdagi bo'sh `content` bo'lak sanalmaydi
    (done,) = completed
    assert done.result.text == "Hello"
    assert done.result.finish_reason is FinishReason.STOP
    assert (done.result.usage.input_tokens, done.result.usage.output_tokens) == (19, 10)


@pytest.mark.parametrize(
    ("finish_reason", "expected"),
    [
        ("stop", FinishReason.STOP),
        ("length", FinishReason.LENGTH),
        ("content_filter", FinishReason.REFUSAL),
        ("tool_calls", FinishReason.OTHER),
        ("function_call", FinishReason.OTHER),
    ],
)
async def test_openai_hujjatdagi_finish_reason_qiymatlari(finish_reason: str, expected: FinishReason) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        choice = {"index": 0, "message": {"role": "assistant", "content": ""}, "finish_reason": finish_reason}
        return httpx.Response(200, json={"model": "m", "choices": [choice], "usage": {}})

    provider = OpenAIProvider(API_KEY, model="m", transport=httpx.MockTransport(handler))
    assert (await provider.generate(REQUEST)).finish_reason is expected


# --------------------------------------------------------------------------------------- Gemini


def _gemini_transport(seen: dict[str, Any]) -> httpx.MockTransport:
    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["headers"] = dict(request.headers)
        seen["body"] = json.loads(request.content)
        # Hujjatda nomi keltirilgan maydonlar: candidates[].content{role, parts[].text}, finishReason,
        # usageMetadata.{promptTokenCount, candidatesTokenCount, thoughtsTokenCount}, modelVersion.
        payload = {
            "candidates": [
                {
                    "content": {"role": "model", "parts": [{"text": "Hello!"}]},
                    "finishReason": "STOP",
                    "index": 0,
                }
            ],
            "usageMetadata": {"promptTokenCount": 5, "candidatesTokenCount": 3, "thoughtsTokenCount": 2},
            "modelVersion": "gemini-sinov",
        }
        return httpx.Response(200, json=payload)

    return httpx.MockTransport(handler)


async def test_gemini_endpoint_yoli_va_maydon_nomlari() -> None:
    seen: dict[str, Any] = {}
    provider = GeminiProvider(API_KEY, model="gemini-sinov", transport=_gemini_transport(seen))
    result = await provider.generate(REQUEST)
    # Hujjatdagi yo'l: POST /v1beta/models/{model}:generateContent (asosiy URL hujjatda aytilmagan:
    # `generativelanguage.googleapis.com` faqat Interactions namunalarida ko'rindi).
    assert (
        seen["url"] == "https://generativelanguage.googleapis.com/v1beta/models/gemini-sinov:generateContent"
    )
    # `x-goog-api-key` hujjatda Interactions namunalarida bor; generateContent uchun jonli sinovda tasdiqlanadi.
    assert seen["headers"]["x-goog-api-key"] == API_KEY
    assert "authorization" not in seen["headers"]
    assert API_KEY not in seen["url"] and API_KEY not in json.dumps(seen["body"])
    assert seen["body"] == {
        "contents": [{"role": "user", "parts": [{"text": "Hello, world"}]}],
        "generationConfig": {"maxOutputTokens": 1024},
        "systemInstruction": {"parts": [{"text": "Sen yordamchisan."}]},
    }
    assert result.text == "Hello!"
    assert result.model == "gemini-sinov"
    # Fikrlash tokenlari chiqish sifatida hisoblanadi: 3 + 2.
    assert (result.usage.input_tokens, result.usage.output_tokens) == (5, 5)


@pytest.mark.parametrize(
    ("finish_reason", "expected"),
    [
        ("STOP", FinishReason.STOP),
        ("MAX_TOKENS", FinishReason.LENGTH),
        ("SAFETY", FinishReason.REFUSAL),
        ("RECITATION", FinishReason.REFUSAL),
        ("BLOCKLIST", FinishReason.REFUSAL),
        ("PROHIBITED_CONTENT", FinishReason.REFUSAL),
        ("SPII", FinishReason.REFUSAL),
        ("OTHER", FinishReason.OTHER),
        ("LANGUAGE", FinishReason.OTHER),
        ("MALFORMED_FUNCTION_CALL", FinishReason.OTHER),
    ],
)
async def test_gemini_hujjatdagi_finish_reason_qiymatlari(finish_reason: str, expected: FinishReason) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        candidate = {"content": {"role": "model", "parts": []}, "finishReason": finish_reason}
        return httpx.Response(200, json={"candidates": [candidate], "usageMetadata": {}})

    provider = GeminiProvider(API_KEY, model="m", transport=httpx.MockTransport(handler))
    assert (await provider.generate(REQUEST)).finish_reason is expected


# --------------------------------------------------------- xato kodlari -> shlyuz xatti-harakati

REAL_BACKENDS = [name for name in BACKENDS if name != "fake"]


@pytest.fixture(params=REAL_BACKENDS)
def real(request: pytest.FixtureRequest) -> Iterator[Backend]:
    value = BACKENDS[request.param]()
    yield value
    value.close()


def _gateway(primary: Any, fallback: Any | None, *, retries: int = 2) -> ProviderGateway:
    async def no_sleep(_: float) -> None:
        return None

    return ProviderGateway(primary, fallback, timeout=5.0, max_retries=retries, sleep=no_sleep)


def _fallback() -> FakeProvider:
    return FakeProvider(name="zaxira", default_model="zaxira-model", replies=[Reply(text="zaxira javobi")])


@pytest.mark.parametrize(
    ("mode", "attempts_on_primary", "falls_back"),
    [
        ("auth", 1, True),  # 401: qayta urinilmaydi, zaxiraga o'tiladi
        ("rate_limited", 3, True),  # 429: 1 + 2 qayta urinish, so'ng zaxira
        ("server_error", 3, True),  # 5xx: shunday
        ("slow", 3, True),  # vaqt tugashi: shunday
        ("bad_request", 1, False),  # 400: na qayta urinish, na zaxira
    ],
)
async def test_haqiqiy_adapter_xatosi_shlyuzda_togri_ishlanadi(
    real: Backend, mode: str, attempts_on_primary: int, falls_back: bool
) -> None:
    real.set_mode(mode)  # type: ignore[arg-type]
    gateway = _gateway(real.provider, _fallback())
    if falls_back:
        outcome = await gateway.generate(REQUEST)
        assert outcome.fallback_used is True
        assert outcome.result.provider == "zaxira"
        attempts = outcome.attempts
    else:
        with pytest.raises(AllProvidersFailed) as error:
            await gateway.generate(REQUEST)
        attempts = error.value.attempts
    primary_attempts = [a for a in attempts if a.provider == real.name]
    assert len(primary_attempts) == attempts_on_primary
    assert all(a.outcome != "ok" for a in primary_attempts)


async def test_xato_qaydlarida_kalit_va_provayder_matni_yoq(real: Backend) -> None:
    real.set_mode("auth")
    gateway = _gateway(real.provider, None)
    with pytest.raises(AllProvidersFailed) as error:
        await gateway.generate(REQUEST)
    dump = repr(error.value) + str(error.value) + repr(error.value.attempts)
    assert API_KEY not in dump
    assert "ichki tafsilot" not in dump


async def test_kalit_jurnalga_chiqmaydi(real: Backend, caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level("DEBUG")
    await real.provider.generate(REQUEST)
    real.set_mode("server_error")
    with pytest.raises(Exception):  # noqa: B017 - faqat jurnal tekshiriladi
        await real.provider.generate(REQUEST)
    assert API_KEY not in caplog.text
