"""Provayder shartnomasi: barcha adapterlar bir xil xulq ko'rsatishi shart.

Har bir test to'rtta provayderda yuradi: soxta, Claude (rasmiy SDK + lokal server), OpenAI va Gemini
(soxta transport). Haqiqiy provayderga so'rov ketmaydi.
"""

from __future__ import annotations

from collections.abc import Iterator

import pytest

from pilla_ai.providers.base import (
    ChatMessage,
    ErrorKind,
    FinishReason,
    GenerateRequest,
    Provider,
    ProviderError,
    StreamCompleted,
    TextDelta,
)

from .support.backends import API_KEY, BACKENDS, CHUNKS, TEXT, Backend

pytestmark = pytest.mark.anyio

REQUEST = GenerateRequest(messages=(ChatMessage(role="user", content="Salom"),))
REAL = [name for name in BACKENDS if name != "fake"]


@pytest.fixture(params=list(BACKENDS))
def backend(request: pytest.FixtureRequest) -> Iterator[Backend]:
    value = BACKENDS[request.param]()
    yield value
    value.close()


async def collect(provider: Provider, request: GenerateRequest) -> tuple[list[str], list[StreamCompleted]]:
    deltas: list[str] = []
    completed: list[StreamCompleted] = []
    async for event in provider.stream(request):
        if isinstance(event, TextDelta):
            assert not completed, "matn bo'lagi yakuniy hodisadan keyin keldi"
            deltas.append(event.text)
        else:
            completed.append(event)
    return deltas, completed


def test_adapter_shartnomani_bajaradi(backend: Backend) -> None:
    assert isinstance(backend.provider, Provider)
    assert backend.provider.name == backend.name


async def test_generate_matn_tugash_sababi_va_tokenlarni_qaytaradi(backend: Backend) -> None:
    result = await backend.provider.generate(REQUEST)
    assert result.text == TEXT
    assert result.finish_reason is FinishReason.STOP
    assert result.provider == backend.name
    assert result.model
    assert result.usage.input_tokens > 0
    assert result.usage.output_tokens > 0


async def test_stream_bolaklar_yigindisi_yakuniy_matnga_teng(backend: Backend) -> None:
    deltas, completed = await collect(backend.provider, REQUEST)
    assert len(completed) == 1
    result = completed[0].result
    assert "".join(deltas) == TEXT == result.text
    assert len(deltas) == len(CHUNKS)
    assert result.finish_reason is FinishReason.STOP
    assert result.provider == backend.name
    assert result.usage.output_tokens > 0


async def test_rad_javobi_xato_emas_alohida_tugash_sababi(backend: Backend) -> None:
    if not backend.has_refusal:
        pytest.skip("provayder API'sida rad javobi tugash sababi yo'q (Ollama)")
    backend.set_mode("refusal")
    result = await backend.provider.generate(REQUEST)
    assert result.finish_reason is FinishReason.REFUSAL
    assert result.text == ""
    _, completed = await collect(backend.provider, REQUEST)
    assert completed[0].result.finish_reason is FinishReason.REFUSAL


async def test_chegaraga_yetgan_javob_toliq_emas_deb_belgilanadi(backend: Backend) -> None:
    backend.set_mode("length")
    assert (await backend.provider.generate(REQUEST)).finish_reason is FinishReason.LENGTH
    _, completed = await collect(backend.provider, REQUEST)
    assert completed[0].result.finish_reason is FinishReason.LENGTH


@pytest.mark.parametrize(
    ("mode", "kind", "retryable"),
    [
        ("rate_limited", ErrorKind.RATE_LIMITED, True),
        ("server_error", ErrorKind.UNAVAILABLE, True),
        ("slow", ErrorKind.TIMEOUT, True),
        ("auth", ErrorKind.AUTH, False),
        ("bad_request", ErrorKind.INVALID_REQUEST, False),
    ],
)
async def test_xatolar_umumiy_turlarga_keltiriladi(
    backend: Backend, mode: str, kind: ErrorKind, retryable: bool
) -> None:
    backend.set_mode(mode)  # type: ignore[arg-type]
    with pytest.raises(ProviderError) as generate_error:
        await backend.provider.generate(REQUEST)
    assert generate_error.value.kind is kind
    assert generate_error.value.retryable is retryable
    assert generate_error.value.provider == backend.name

    with pytest.raises(ProviderError) as stream_error:
        await collect(backend.provider, REQUEST)
    assert stream_error.value.kind is kind


# ------------------------------------------------------------------ faqat haqiqiy adapterlar


@pytest.fixture(params=REAL)
def real(request: pytest.FixtureRequest) -> Iterator[Backend]:
    value = BACKENDS[request.param]()
    yield value
    value.close()


async def test_sorov_provayder_shakliga_togri_ogiriladi(real: Backend) -> None:
    request = GenerateRequest(
        system="Sen ona tili o'qituvchisisan.",
        messages=(
            ChatMessage(role="user", content="Ot nima?"),
            ChatMessage(role="assistant", content="Ot — predmet nomini bildiradi."),
            ChatMessage(role="user", content="Misol keltir."),
        ),
        max_output_tokens=321,
    )
    await real.provider.generate(request)
    assert real.seen.system == "Sen ona tili o'qituvchisisan."
    assert real.seen.messages == [
        ("user", "Ot nima?"),
        ("assistant", "Ot — predmet nomini bildiradi."),
        ("user", "Misol keltir."),
    ]
    assert real.seen.max_output_tokens == 321
    assert real.seen.stream is False
    assert real.seen.model


async def test_sorovda_korsatilgan_model_sozlamadagidan_ustun(real: Backend) -> None:
    await real.provider.generate(REQUEST)
    default_model = real.seen.model
    await real.provider.generate(REQUEST.model_copy(update={"model": "boshqa-model"}))
    assert real.seen.model == "boshqa-model" != default_model


async def test_kalit_faqat_sarlavhada_ketadi_va_xato_matniga_chiqmaydi(real: Backend) -> None:
    await real.provider.generate(REQUEST)
    # Kalitsiz (lokal) provayder hech qanday kalit sarlavhasi yubormaydi.
    assert real.seen.api_key == (None if real.keyless else API_KEY)

    real.set_mode("auth")
    with pytest.raises(ProviderError) as error:
        await real.provider.generate(REQUEST)
    for text in (str(error.value), error.value.detail, repr(error.value)):
        assert API_KEY not in text
        # Provayder qaytargan xato matni ham tashqariga chiqmaydi.
        assert "ichki tafsilot" not in text


async def test_oqim_sorovi_oqim_sifatida_yuboriladi(real: Backend) -> None:
    await collect(real.provider, REQUEST)
    assert real.seen.stream is True
