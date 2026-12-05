"""Shartnoma testlari uchun: har bir provayder adapteri va uning o'rnini bosuvchi "provayder tomoni".

Haqiqiy provayderga so'rov ketmaydi. Claude adapteri rasmiy SDK orqali lokal HTTP serverga ulanadi
(SDK'ning haqiqiy so'rov va javob tahlili sinaladi); OpenAI va Gemini adapterlari httpx'ning soxta
transporti bilan ishlaydi. Har bir tomon bir xil ssenariylarni (`mode`) o'z API shaklida qaytaradi.
"""

from __future__ import annotations

import json
import threading
import time
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Literal

import httpx

from pilla_ai.providers.base import Provider
from pilla_ai.providers.claude import ClaudeProvider
from pilla_ai.providers.fake import FakeProvider, Reply
from pilla_ai.providers.gemini import GeminiProvider
from pilla_ai.providers.ollama import OllamaProvider
from pilla_ai.providers.openai import OpenAIProvider

Mode = Literal["ok", "refusal", "length", "rate_limited", "server_error", "auth", "bad_request", "slow"]

API_KEY = "sk-test-FAQAT-SINOV-UCHUN-0123456789"
TEXT = "Salom dunyo bu sinov"
CHUNKS = ["Salom", " dunyo", " bu", " sinov"]
STATUS = {"rate_limited": 429, "server_error": 500, "auth": 401, "bad_request": 400}
#: Adapterlarning vaqt chegarasi (soniya) va "sekin" javobning kechikishi.
TIMEOUT = 0.4
SLOW_DELAY = 1.2


@dataclass
class Seen:
    """Provayder tomoni ko'rgan oxirgi so'rov (adapter nima yuborganini tekshirish uchun)."""

    api_key: str | None = None
    model: str | None = None
    system: str | None = None
    # (rol, matn) juftliklari; rol "user" yoki "assistant" ga keltirilgan.
    messages: list[tuple[str, str]] = field(default_factory=list)
    max_output_tokens: int | None = None
    stream: bool = False
    # Faqat Ollama: `think` maydoni (yuborilmagan bo'lsa "yuborilmagan").
    think: Any = None


@dataclass
class Backend:
    name: str
    provider: Provider
    seen: Seen
    _set_mode: Any
    _close: Any = None
    # Kalitsiz provayder (lokal Ollama): kalit sarlavhasi umuman yuborilmasligi tekshiriladi.
    keyless: bool = False
    # Provayderda "rad javobi" tugash sababi yo'q (Ollama): rad etish oddiy matn bo'lib keladi.
    has_refusal: bool = True

    def set_mode(self, mode: Mode) -> None:
        self._set_mode(mode)

    def close(self) -> None:
        if self._close:
            self._close()


# ----------------------------------------------------------------------------------------- Claude


def _sse(event: str, data: dict) -> bytes:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n".encode()


def claude_backend() -> Backend:
    state = {"mode": "ok"}
    seen = Seen()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args: Any) -> None:  # jim
            pass

        def do_POST(self) -> None:
            body = json.loads(self.rfile.read(int(self.headers.get("content-length", "0"))) or b"{}")
            # SDK kalitni qaysi sarlavhada yuborishi uning versiyasiga bog'liq (2.x: Authorization: Bearer).
            seen.api_key = self.headers.get("x-api-key") or self.headers.get(
                "authorization", ""
            ).removeprefix("Bearer ")
            seen.model = body.get("model")
            seen.system = body.get("system")
            seen.messages = [(m["role"], m["content"]) for m in body.get("messages", [])]
            seen.max_output_tokens = body.get("max_tokens")
            seen.stream = bool(body.get("stream"))
            mode = state["mode"]

            if mode in STATUS:
                payload = json.dumps(
                    {"type": "error", "error": {"type": "api_error", "message": "ichki tafsilot"}}
                )
                self._send(STATUS[mode], "application/json", payload.encode())
                return
            if mode == "slow":
                time.sleep(SLOW_DELAY)
            stop_reason = {"refusal": "refusal", "length": "max_tokens"}.get(mode, "end_turn")
            text = "" if mode == "refusal" else TEXT
            usage = {"input_tokens": 11, "output_tokens": 4}
            message = {
                "id": "msg_test",
                "type": "message",
                "role": "assistant",
                "model": body.get("model"),
                "stop_sequence": None,
            }
            if not seen.stream:
                payload = {
                    **message,
                    "content": [{"type": "text", "text": text}],
                    "stop_reason": stop_reason,
                    "usage": usage,
                }
                self._send(200, "application/json", json.dumps(payload).encode())
                return
            events = [
                _sse(
                    "message_start",
                    {
                        "type": "message_start",
                        "message": {
                            **message,
                            "content": [],
                            "stop_reason": None,
                            "usage": {"input_tokens": 11, "output_tokens": 0},
                        },
                    },
                ),
                _sse(
                    "content_block_start",
                    {
                        "type": "content_block_start",
                        "index": 0,
                        "content_block": {"type": "text", "text": ""},
                    },
                ),
            ]
            for chunk in [] if mode == "refusal" else CHUNKS:
                events.append(
                    _sse(
                        "content_block_delta",
                        {
                            "type": "content_block_delta",
                            "index": 0,
                            "delta": {"type": "text_delta", "text": chunk},
                        },
                    )
                )
            events += [
                _sse("content_block_stop", {"type": "content_block_stop", "index": 0}),
                _sse(
                    "message_delta",
                    {
                        "type": "message_delta",
                        "delta": {"stop_reason": stop_reason, "stop_sequence": None},
                        "usage": {"output_tokens": 4},
                    },
                ),
                _sse("message_stop", {"type": "message_stop"}),
            ]
            self._send(200, "text/event-stream", b"".join(events))

        def _send(self, status: int, content_type: str, payload: bytes) -> None:
            try:
                self.send_response(status)
                self.send_header("content-type", content_type)
                self.send_header("content-length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
            except (BrokenPipeError, ConnectionResetError):
                pass  # mijoz vaqt chegarasi sababli ulanishni uzgan

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    provider = ClaudeProvider(
        API_KEY, timeout=TIMEOUT, base_url=f"http://127.0.0.1:{server.server_address[1]}"
    )

    def close() -> None:
        server.shutdown()
        server.server_close()

    return Backend("claude", provider, seen, lambda mode: state.update(mode=mode), close)


# ----------------------------------------------------------------------------------------- OpenAI


def openai_backend() -> Backend:
    state = {"mode": "ok"}
    seen = Seen()

    async def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        assert request.url.path == "/v1/chat/completions"
        seen.api_key = request.headers.get("authorization", "").removeprefix("Bearer ")
        seen.model = body.get("model")
        messages = body.get("messages", [])
        seen.system = next((m["content"] for m in messages if m["role"] == "system"), None)
        seen.messages = [(m["role"], m["content"]) for m in messages if m["role"] != "system"]
        seen.max_output_tokens = body.get("max_completion_tokens")
        seen.stream = bool(body.get("stream"))
        mode = state["mode"]

        if mode in STATUS:
            return httpx.Response(STATUS[mode], json={"error": {"message": "ichki tafsilot"}})
        if mode == "slow":
            raise httpx.ReadTimeout("sinov: javob kechikdi", request=request)
        finish = {"refusal": "content_filter", "length": "length"}.get(mode, "stop")
        text = "" if mode == "refusal" else TEXT
        usage = {"prompt_tokens": 11, "completion_tokens": 4, "total_tokens": 15}
        if not seen.stream:
            return httpx.Response(
                200,
                json={
                    "model": body["model"],
                    "choices": [
                        {
                            "index": 0,
                            "message": {"role": "assistant", "content": text},
                            "finish_reason": finish,
                        }
                    ],
                    "usage": usage,
                },
            )
        chunks = [] if mode == "refusal" else CHUNKS
        lines = [
            {
                "model": body["model"],
                "choices": [{"index": 0, "delta": {"content": c}, "finish_reason": None}],
            }
            for c in chunks
        ]
        lines.append(
            {"model": body["model"], "choices": [{"index": 0, "delta": {}, "finish_reason": finish}]}
        )
        lines.append({"model": body["model"], "choices": [], "usage": usage})
        payload = "".join(f"data: {json.dumps(line)}\n\n" for line in lines) + "data: [DONE]\n\n"
        return httpx.Response(200, content=payload.encode(), headers={"content-type": "text/event-stream"})

    provider = OpenAIProvider(
        API_KEY, model="openai-sinov-modeli", timeout=TIMEOUT, transport=httpx.MockTransport(handler)
    )
    return Backend("openai", provider, seen, lambda mode: state.update(mode=mode))


# ----------------------------------------------------------------------------------------- Gemini


def gemini_backend() -> Backend:
    state = {"mode": "ok"}
    seen = Seen()

    async def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        model, _, method = request.url.path.removeprefix("/v1beta/models/").partition(":")
        assert method in {"generateContent", "streamGenerateContent"}
        seen.api_key = request.headers.get("x-goog-api-key")
        seen.model = model
        instruction = body.get("systemInstruction")
        seen.system = instruction["parts"][0]["text"] if instruction else None
        seen.messages = [
            ("user" if c["role"] == "user" else "assistant", c["parts"][0]["text"])
            for c in body.get("contents", [])
        ]
        seen.max_output_tokens = body.get("generationConfig", {}).get("maxOutputTokens")
        seen.stream = method == "streamGenerateContent"
        mode = state["mode"]

        if mode in STATUS:
            return httpx.Response(STATUS[mode], json={"error": {"message": "ichki tafsilot"}})
        if mode == "slow":
            raise httpx.ReadTimeout("sinov: javob kechikdi", request=request)
        finish = {"refusal": "SAFETY", "length": "MAX_TOKENS"}.get(mode, "STOP")
        usage = {
            "promptTokenCount": 11,
            "candidatesTokenCount": 3,
            "thoughtsTokenCount": 1,
            "totalTokenCount": 15,
        }

        def candidate(text: str, finish_reason: str | None) -> dict:
            value: dict = {"content": {"role": "model", "parts": [{"text": text}] if text else []}}
            if finish_reason:
                value["finishReason"] = finish_reason
            return value

        if not seen.stream:
            text = "" if mode == "refusal" else TEXT
            return httpx.Response(
                200,
                json={"candidates": [candidate(text, finish)], "usageMetadata": usage, "modelVersion": model},
            )
        assert request.url.params.get("alt") == "sse"
        chunks = [] if mode == "refusal" else CHUNKS
        lines = [{"candidates": [candidate(c, None)], "modelVersion": model} for c in chunks]
        lines.append({"candidates": [candidate("", finish)], "usageMetadata": usage, "modelVersion": model})
        payload = "".join(f"data: {json.dumps(line)}\n\n" for line in lines)
        return httpx.Response(200, content=payload.encode(), headers={"content-type": "text/event-stream"})

    provider = GeminiProvider(
        API_KEY, model="gemini-sinov-modeli", timeout=TIMEOUT, transport=httpx.MockTransport(handler)
    )
    return Backend("gemini", provider, seen, lambda mode: state.update(mode=mode))


# ----------------------------------------------------------------------------------------- Ollama


def ollama_backend() -> Backend:
    """Lokal HTTP server Ollama'ning `/api/chat` shaklida (hujjat: docs/api.md): NDJSON oqim, xato qatori."""
    state = {"mode": "ok"}
    seen = Seen()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args: Any) -> None:  # jim
            pass

        def do_POST(self) -> None:
            assert self.path == "/api/chat"
            body = json.loads(self.rfile.read(int(self.headers.get("content-length", "0"))) or b"{}")
            seen.api_key = self.headers.get("authorization")
            seen.model = body.get("model")
            messages = body.get("messages", [])
            seen.system = next((m["content"] for m in messages if m["role"] == "system"), None)
            seen.messages = [(m["role"], m["content"]) for m in messages if m["role"] != "system"]
            seen.max_output_tokens = (body.get("options") or {}).get("num_predict")
            seen.stream = bool(body.get("stream"))
            seen.think = body.get("think", "yuborilmagan")
            mode = state["mode"]

            if mode in STATUS:
                self._send(STATUS[mode], "application/json", json.dumps({"error": "ichki tafsilot"}).encode())
                return
            if mode == "slow":
                time.sleep(SLOW_DELAY)
            done_reason = "length" if mode == "length" else "stop"
            counts = {"prompt_eval_count": 11, "eval_count": 4}
            base = {"model": body.get("model"), "created_at": "2026-12-05T00:00:00Z"}
            if not seen.stream:
                payload = {
                    **base,
                    "message": {"role": "assistant", "content": TEXT, "thinking": "ICHKI FIKR"},
                    "done": True,
                    "done_reason": done_reason,
                    **counts,
                }
                self._send(200, "application/json", json.dumps(payload).encode())
                return
            lines = [
                {**base, "message": {"role": "assistant", "content": chunk}, "done": False}
                for chunk in CHUNKS
            ]
            lines.append(
                {
                    **base,
                    "message": {"role": "assistant", "content": ""},
                    "done": True,
                    "done_reason": done_reason,
                    **counts,
                }
            )
            payload = "".join(json.dumps(line) + "\n" for line in lines).encode()
            self._send(200, "application/x-ndjson", payload)

        def _send(self, status: int, content_type: str, payload: bytes) -> None:
            try:
                self.send_response(status)
                self.send_header("content-type", content_type)
                self.send_header("content-length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
            except (BrokenPipeError, ConnectionResetError):
                pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    provider = OllamaProvider(
        model="ollama-sinov-modeli",
        timeout=TIMEOUT,
        base_url=f"http://127.0.0.1:{server.server_address[1]}",
    )

    def close() -> None:
        server.shutdown()
        server.server_close()

    return Backend(
        "ollama",
        provider,
        seen,
        lambda mode: state.update(mode=mode),
        close,
        keyless=True,
        has_refusal=False,
    )


# ----------------------------------------------------------------------------------------- Soxta


def fake_backend() -> Backend:
    """Soxta provayder ham xuddi shu shartnomani bajarishi shart: testlar unga tayanadi."""
    from pilla_ai.providers.base import ErrorKind, FinishReason

    provider = FakeProvider(replies=[Reply(text=TEXT)])
    seen = Seen()
    replies = {
        "ok": Reply(text=TEXT),
        "refusal": Reply(text="", finish_reason=FinishReason.REFUSAL),
        "length": Reply(text=TEXT, finish_reason=FinishReason.LENGTH),
        "rate_limited": Reply(error=ErrorKind.RATE_LIMITED),
        "server_error": Reply(error=ErrorKind.UNAVAILABLE),
        "auth": Reply(error=ErrorKind.AUTH),
        "bad_request": Reply(error=ErrorKind.INVALID_REQUEST),
        "slow": Reply(error=ErrorKind.TIMEOUT),
    }

    def set_mode(mode: Mode) -> None:
        provider.replies = [replies[mode]]

    return Backend("fake", provider, seen, set_mode)


BACKENDS = {
    "fake": fake_backend,
    "claude": claude_backend,
    "openai": openai_backend,
    "gemini": gemini_backend,
    "ollama": ollama_backend,
}
