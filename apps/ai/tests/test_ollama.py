"""Ollama adapteri: hujjatdagi shakl, fikrlash izi, xato turlari va sozlamalar. Tarmoq yo'q.

Fixture manbasi: github.com/ollama/ollama docs/api.md (`/api/chat` javob namunasi), docs/api/errors.mdx
(oqim ichidagi xato qatori), docs/capabilities/thinking.mdx (`think`, `message.thinking`) — 2026-12-05.
"""

from __future__ import annotations

import json

import httpx
import pytest

from pilla_ai.config import SettingsError, load_settings
from pilla_ai.gateway import ProviderGateway
from pilla_ai.providers.base import (
    ChatMessage,
    ErrorKind,
    FinishReason,
    GenerateRequest,
    ProviderError,
    StreamCompleted,
    TextDelta,
)
from pilla_ai.providers.ollama import OllamaProvider
from pilla_ai.registry import build_gateway, build_provider, provider_states

pytestmark = pytest.mark.anyio

REQUEST = GenerateRequest(messages=(ChatMessage(role="user", content="Salom"),), system="Tizim")

#: docs/api.md dagi javob namunasi (o'zgartirilmagan).
DOC_RESPONSE = {
    "model": "llama3.2",
    "created_at": "2023-12-12T14:13:43.416799Z",
    "message": {"role": "assistant", "content": "Hello! How are you today?"},
    "done": True,
    "total_duration": 5191566416,
    "load_duration": 2154458,
    "prompt_eval_count": 26,
    "prompt_eval_duration": 383809000,
    "eval_count": 298,
    "eval_duration": 4799921000,
}


def provider(handler, **kwargs) -> OllamaProvider:  # type: ignore[no-untyped-def]
    return OllamaProvider(model="qwen-sinov", transport=httpx.MockTransport(handler), **kwargs)


async def test_hujjat_namunasi_oqiladi_va_tokenlar_olinadi() -> None:
    sent: dict = {}

    async def handler(request: httpx.Request) -> httpx.Response:
        sent.update(json.loads(request.content))
        sent["path"] = request.url.path
        return httpx.Response(200, json=DOC_RESPONSE)

    result = await provider(handler).generate(REQUEST)
    assert sent["path"] == "/api/chat"
    assert sent["stream"] is False and sent["think"] is False
    assert sent["messages"][0] == {"role": "system", "content": "Tizim"}
    assert sent["options"] == {"num_predict": 1024}
    assert result.text == "Hello! How are you today?"
    assert (result.usage.input_tokens, result.usage.output_tokens) == (26, 298)
    assert result.model == "llama3.2"
    # Namunada done_reason yo'q: tugash sababi noma'lum deb belgilanadi, o'ylab topilmaydi.
    assert result.finish_reason is FinishReason.OTHER


async def test_fikrlash_izi_javobga_qoshilmaydi_va_think_sozlanadi() -> None:
    bodies: list[dict] = []

    async def handler(request: httpx.Request) -> httpx.Response:
        bodies.append(json.loads(request.content))
        message = {"role": "assistant", "content": "Javob", "thinking": "ICHKI FIKR"}
        return httpx.Response(200, json={**DOC_RESPONSE, "message": message, "done_reason": "stop"})

    assert (await provider(handler).generate(REQUEST)).text == "Javob"
    await provider(handler, think=True).generate(REQUEST)
    await provider(handler, think=None).generate(REQUEST)
    assert [b.get("think", "yo'q") for b in bodies] == [False, True, "yo'q"]


async def test_model_topilmasa_sozlama_xatosi_zaxiraga_otish_mumkin() -> None:
    async def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(404, json={"error": "model 'x' not found"})

    with pytest.raises(ProviderError) as error:
        await provider(handler).generate(REQUEST)
    assert error.value.kind is ErrorKind.NOT_CONFIGURED
    assert "not found" not in error.value.detail
    with pytest.raises(ProviderError) as stream_error:
        async for _ in provider(handler).stream(REQUEST):
            pass
    assert stream_error.value.kind is ErrorKind.NOT_CONFIGURED


async def test_oqim_ichidagi_xato_qatori_provayder_xatosiga_aylanadi() -> None:
    async def handler(request: httpx.Request) -> httpx.Response:
        lines = [
            {"model": "m", "message": {"role": "assistant", "content": "Yes"}, "done": False},
            {"error": "an error was encountered while running the model"},
        ]
        return httpx.Response(200, content="".join(json.dumps(x) + "\n" for x in lines).encode())

    seen: list[str] = []
    with pytest.raises(ProviderError) as error:
        async for event in provider(handler).stream(REQUEST):
            if isinstance(event, TextDelta):
                seen.append(event.text)
    assert seen == ["Yes"]
    assert error.value.kind is ErrorKind.UNAVAILABLE
    assert "encountered" not in error.value.detail


async def test_done_siz_tugagan_oqim_natija_deb_korsatilmaydi() -> None:
    async def handler(request: httpx.Request) -> httpx.Response:
        line = {"model": "m", "message": {"role": "assistant", "content": "yarim"}, "done": False}
        return httpx.Response(200, content=(json.dumps(line) + "\n").encode())

    with pytest.raises(ProviderError) as error:
        async for _ in provider(handler).stream(REQUEST):
            pass
    assert error.value.kind is ErrorKind.UNAVAILABLE


async def test_oqim_oxirgi_qatori_hisoblagich_va_sababni_beradi() -> None:
    async def handler(request: httpx.Request) -> httpx.Response:
        assert json.loads(request.content)["stream"] is True
        lines = [
            {"model": "m", "message": {"role": "assistant", "content": "Sa"}, "done": False},
            {"model": "m", "message": {"role": "assistant", "content": "lom"}, "done": False},
            {
                "model": "m",
                "message": {"role": "assistant", "content": ""},
                "done": True,
                "done_reason": "length",
                "prompt_eval_count": 7,
                "eval_count": 2,
            },
        ]
        return httpx.Response(200, content="".join(json.dumps(x) + "\n" for x in lines).encode())

    events = [event async for event in provider(handler).stream(REQUEST)]
    assert [e.text for e in events if isinstance(e, TextDelta)] == ["Sa", "lom"]
    done = events[-1]
    assert isinstance(done, StreamCompleted)
    assert done.result.text == "Salom" and done.result.finish_reason is FinishReason.LENGTH
    assert (done.result.usage.input_tokens, done.result.usage.output_tokens) == (7, 2)


async def test_ollama_ishlamasa_ulanish_xatosi_vaqtinchalik() -> None:
    # Hech kim tinglamaydigan port: ulanish rad etiladi.
    unreachable = OllamaProvider(model="m", base_url="http://127.0.0.1:9", timeout=2)
    with pytest.raises(ProviderError) as error:
        await unreachable.generate(REQUEST)
    assert error.value.kind is ErrorKind.UNAVAILABLE and error.value.retryable


# ------------------------------------------------------------------------------------- sozlamalar


def test_ollama_uchun_model_majburiy_kalit_kerak_emas() -> None:
    with pytest.raises(SettingsError) as error:
        load_settings({"AI_PRIMARY_PROVIDER": "ollama"})
    assert error.value.variables == ["AI_PRIMARY_PROVIDER"]

    settings = load_settings({"AI_PRIMARY_PROVIDER": "ollama", "AI_OLLAMA_MODEL": "qwen3.5:9b"})
    assert settings.ollama_url == "http://127.0.0.1:11434" and settings.ollama_think == "off"
    assert provider_states(settings)["ollama"] == "configured"
    assert isinstance(build_gateway(settings), ProviderGateway)
    built = build_provider("ollama", settings)
    assert isinstance(built, OllamaProvider) and built.name == "ollama"


@pytest.mark.parametrize(
    ("env", "variable"),
    [
        ({"AI_OLLAMA_URL": "file:///etc/passwd"}, "AI_OLLAMA_URL"),
        ({"AI_OLLAMA_THINK": "balki"}, "AI_OLLAMA_THINK"),
    ],
)
def test_notogri_ollama_sozlamasi_rad_etiladi(env: dict[str, str], variable: str) -> None:
    with pytest.raises(SettingsError) as error:
        load_settings({"AI_PRIMARY_PROVIDER": "ollama", "AI_OLLAMA_MODEL": "m", **env})
    assert error.value.variables == [variable]


def test_qoralama_promptlar_faqat_lokal_provayder_bilan() -> None:
    key = "sk-test-FAQAT-SINOV-UCHUN-0123456789"
    assert load_settings({}).allow_draft_prompts is False
    ok = load_settings(
        {"AI_PRIMARY_PROVIDER": "ollama", "AI_OLLAMA_MODEL": "m", "AI_ALLOW_DRAFT_PROMPTS": "true"}
    )
    assert ok.allow_draft_prompts is True
    for env in (
        {"AI_ALLOW_DRAFT_PROMPTS": "true"},  # provayder yo'q
        {
            "AI_ALLOW_DRAFT_PROMPTS": "true",
            "AI_PRIMARY_PROVIDER": "claude",
            "ANTHROPIC_API_KEY": key,
            "AI_ALLOW_PAID_PROVIDERS": "true",
        },
        {  # zaxira to'lovli provayder bo'lsa ham yo'q
            "AI_ALLOW_DRAFT_PROMPTS": "true",
            "AI_PRIMARY_PROVIDER": "ollama",
            "AI_OLLAMA_MODEL": "m",
            "AI_FALLBACK_PROVIDER": "claude",
            "ANTHROPIC_API_KEY": key,
            "AI_ALLOW_PAID_PROVIDERS": "true",
        },
    ):
        with pytest.raises(SettingsError) as error:
            load_settings(env)
        assert error.value.variables == ["AI_ALLOW_DRAFT_PROMPTS"]
