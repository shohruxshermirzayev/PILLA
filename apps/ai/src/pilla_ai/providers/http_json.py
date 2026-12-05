"""OpenAI, Gemini va Ollama adapterlari uchun umumiy HTTP qismi (httpx)."""

from __future__ import annotations

import json
from collections.abc import AsyncIterator

import httpx

from .base import ErrorKind, ProviderError


def error_from_status(provider: str, status: int) -> ProviderError:
    if status == 429:
        kind = ErrorKind.RATE_LIMITED
    elif status in (401, 403):
        kind = ErrorKind.AUTH
    elif status == 408 or status >= 500:
        kind = ErrorKind.UNAVAILABLE
    else:
        kind = ErrorKind.INVALID_REQUEST
    # Xato matni ataylab olinmaydi: unda so'rov tafsilotlari bo'lishi mumkin.
    return ProviderError(provider, kind, f"HTTP {status}")


def error_from_transport(provider: str, error: httpx.HTTPError) -> ProviderError:
    kind = ErrorKind.TIMEOUT if isinstance(error, httpx.TimeoutException) else ErrorKind.UNAVAILABLE
    return ProviderError(provider, kind, type(error).__name__)


async def post_json(provider: str, client: httpx.AsyncClient, url: str, *, headers: dict, body: dict) -> dict:
    try:
        response = await client.post(url, headers=headers, json=body)
    except httpx.HTTPError as error:
        raise error_from_transport(provider, error) from error
    if response.status_code != 200:
        raise error_from_status(provider, response.status_code)
    try:
        return response.json()
    except ValueError as error:
        raise ProviderError(provider, ErrorKind.UNAVAILABLE, "javob JSON emas") from error


async def post_sse(
    provider: str, client: httpx.AsyncClient, url: str, *, headers: dict, body: dict
) -> AsyncIterator[dict]:
    """Server yuborgan hodisalar oqimi (SSE): har bir `data:` qatoridagi JSON obyekt."""
    try:
        async with client.stream("POST", url, headers=headers, json=body) as response:
            if response.status_code != 200:
                raise error_from_status(provider, response.status_code)
            async for line in response.aiter_lines():
                if not line.startswith("data:"):
                    continue
                data = line[len("data:") :].strip()
                if not data or data == "[DONE]":
                    continue
                try:
                    yield json.loads(data)
                except ValueError as error:
                    raise ProviderError(provider, ErrorKind.UNAVAILABLE, "oqimda JSON emas") from error
    except httpx.HTTPError as error:
        raise error_from_transport(provider, error) from error


async def post_ndjson(
    provider: str, client: httpx.AsyncClient, url: str, *, headers: dict, body: dict
) -> AsyncIterator[dict]:
    """Qatorma-qator JSON oqimi (NDJSON, `application/x-ndjson`): har bir bo'sh bo'lmagan qator — obyekt.

    Oqim boshlangach xato bo'lsa, server status kodini o'zgartira olmaydi: xato `{"error": ...}` qatori
    sifatida keladi. Bu ham `ProviderError` ga aylanadi (xato matni olinmaydi).
    """
    try:
        async with client.stream("POST", url, headers=headers, json=body) as response:
            if response.status_code != 200:
                raise error_from_status(provider, response.status_code)
            async for line in response.aiter_lines():
                line = line.strip()
                if not line:
                    continue
                try:
                    item = json.loads(line)
                except ValueError as error:
                    raise ProviderError(provider, ErrorKind.UNAVAILABLE, "oqimda JSON emas") from error
                if isinstance(item, dict) and item.get("error"):
                    raise ProviderError(provider, ErrorKind.UNAVAILABLE, "oqim ichida xato")
                yield item
    except httpx.HTTPError as error:
        raise error_from_transport(provider, error) from error
