"""Provayder shlyuzi: vaqt chegarasi, cheklangan qayta urinish, zaxira va halollik qoidalari."""

from __future__ import annotations

import pytest

from pilla_ai.gateway import AllProvidersFailed, Attempt, GatewayResult, ProviderGateway, StreamInterrupted
from pilla_ai.providers.base import ChatMessage, ErrorKind, FinishReason, GenerateRequest, TextDelta
from pilla_ai.providers.fake import FakeProvider, Reply

pytestmark = pytest.mark.anyio

REQUEST = GenerateRequest(messages=(ChatMessage(role="user", content="Salom"),))


class Sleeps:
    """Kutishlarni yozib oladi: testlar haqiqatan kutmaydi."""

    def __init__(self) -> None:
        self.seconds: list[float] = []

    async def __call__(self, seconds: float) -> None:
        self.seconds.append(seconds)


class Log:
    def __init__(self) -> None:
        self.attempts: list[Attempt] = []

    def record(self, attempt: Attempt) -> None:
        self.attempts.append(attempt)


def provider(name: str, *replies: Reply) -> FakeProvider:
    return FakeProvider(name=name, default_model=f"{name}-model", replies=list(replies))


def gateway(
    primary: FakeProvider, fallback: FakeProvider | None = None, **options
) -> tuple[ProviderGateway, Sleeps]:
    sleeps = Sleeps()
    return ProviderGateway(primary, fallback, sleep=sleeps, **options), sleeps


async def stream_all(gw: ProviderGateway) -> tuple[str, GatewayResult]:
    text = ""
    final: GatewayResult | None = None
    async for event in gw.stream(REQUEST):
        if isinstance(event, TextDelta):
            text += event.text
        else:
            final = event
    assert final is not None
    return text, final


# ----------------------------------------------------------------------------------------- generate


async def test_asosiy_provayder_javob_bersa_zaxira_chaqirilmaydi() -> None:
    primary, fallback = provider("asosiy", Reply(text="javob")), provider("zaxira")
    gw, sleeps = gateway(primary, fallback)
    outcome = await gw.generate(REQUEST)
    assert outcome.result.text == "javob"
    assert outcome.result.provider == "asosiy"
    assert outcome.fallback_used is False
    assert [a.outcome for a in outcome.attempts] == ["ok"]
    assert fallback.calls == [] and sleeps.seconds == []


async def test_vaqtinchalik_xatoda_cheklangan_marta_qayta_uriniladi() -> None:
    primary = provider(
        "asosiy",
        Reply(error=ErrorKind.UNAVAILABLE),
        Reply(error=ErrorKind.RATE_LIMITED),
        Reply(text="uchinchi"),
    )
    gw, sleeps = gateway(primary, max_retries=2)
    outcome = await gw.generate(REQUEST)
    assert outcome.result.text == "uchinchi"
    assert [a.outcome for a in outcome.attempts] == ["unavailable", "rate_limited", "ok"]
    assert len(primary.calls) == 3
    # Har bir qayta urinishdan oldin kutish bor va u ortib boradi.
    assert sleeps.seconds == [0.5, 1.0]


async def test_qayta_urinishlar_soni_chegaradan_oshmaydi() -> None:
    primary = provider("asosiy", Reply(error=ErrorKind.UNAVAILABLE))
    gw, _ = gateway(primary, max_retries=2)
    with pytest.raises(AllProvidersFailed) as error:
        await gw.generate(REQUEST)
    assert len(primary.calls) == 3  # 1 urinish + 2 qayta urinish
    assert error.value.kind is ErrorKind.UNAVAILABLE
    assert [a.outcome for a in error.value.attempts] == ["unavailable"] * 3


async def test_qayta_urinish_ochirilgan_bolsa_bir_marta_chaqiriladi() -> None:
    primary = provider("asosiy", Reply(error=ErrorKind.UNAVAILABLE))
    gw, sleeps = gateway(primary, max_retries=0)
    with pytest.raises(AllProvidersFailed):
        await gw.generate(REQUEST)
    assert len(primary.calls) == 1 and sleeps.seconds == []


async def test_vaqt_chegarasi_sekin_javobni_toxtatadi() -> None:
    primary = provider("asosiy", Reply(text="kech", delay=5.0))
    gw, _ = gateway(primary, timeout=0.05, max_retries=0)
    with pytest.raises(AllProvidersFailed) as error:
        await gw.generate(REQUEST)
    assert error.value.kind is ErrorKind.TIMEOUT
    assert error.value.attempts[0].latency_ms < 2000


async def test_asosiy_ishlamasa_zaxiraga_otiladi_va_bu_natijada_korsatiladi() -> None:
    primary = provider("asosiy", Reply(error=ErrorKind.UNAVAILABLE))
    fallback = provider("zaxira", Reply(text="zaxira javobi"))
    gw, _ = gateway(primary, fallback, max_retries=1)
    outcome = await gw.generate(REQUEST)
    # Halollik: javobni kim bergani va zaxira ishlatilgani yashirilmaydi.
    assert outcome.fallback_used is True
    assert outcome.result.provider == "zaxira"
    assert outcome.result.model == "zaxira-model"
    assert [(a.provider, a.outcome) for a in outcome.attempts] == [
        ("asosiy", "unavailable"),
        ("asosiy", "unavailable"),
        ("zaxira", "ok"),
    ]


async def test_vaqt_tugaganda_ham_zaxiraga_otiladi() -> None:
    primary = provider("asosiy", Reply(text="kech", delay=5.0))
    fallback = provider("zaxira", Reply(text="zaxira javobi"))
    gw, _ = gateway(primary, fallback, timeout=0.05, max_retries=0)
    outcome = await gw.generate(REQUEST)
    assert outcome.fallback_used is True
    assert outcome.attempts[0].outcome == "timeout"


async def test_kalit_xatosida_qayta_urinilmaydi_lekin_zaxiraga_otiladi() -> None:
    primary = provider("asosiy", Reply(error=ErrorKind.AUTH))
    fallback = provider("zaxira", Reply(text="zaxira javobi"))
    gw, sleeps = gateway(primary, fallback, max_retries=2)
    outcome = await gw.generate(REQUEST)
    assert len(primary.calls) == 1 and sleeps.seconds == []
    assert outcome.fallback_used is True


async def test_notogri_sorovda_qayta_urinilmaydi_va_zaxiraga_otilmaydi() -> None:
    primary = provider("asosiy", Reply(error=ErrorKind.INVALID_REQUEST))
    fallback = provider("zaxira", Reply(text="zaxira javobi"))
    gw, _ = gateway(primary, fallback, max_retries=2)
    with pytest.raises(AllProvidersFailed) as error:
        await gw.generate(REQUEST)
    assert error.value.kind is ErrorKind.INVALID_REQUEST
    assert len(primary.calls) == 1
    assert fallback.calls == []


async def test_rad_javobi_xato_emas_zaxiraga_otilmaydi() -> None:
    # Boshqa model javobi "asl javob" sifatida yashirincha berilmaydi.
    primary = provider("asosiy", Reply(text="", finish_reason=FinishReason.REFUSAL))
    fallback = provider("zaxira", Reply(text="boshqa model javobi"))
    gw, _ = gateway(primary, fallback)
    outcome = await gw.generate(REQUEST)
    assert outcome.result.finish_reason is FinishReason.REFUSAL
    assert outcome.result.provider == "asosiy"
    assert outcome.fallback_used is False
    assert fallback.calls == []


async def test_ikkalasi_ham_ishlamasa_xato_javob_oylab_topilmaydi() -> None:
    primary = provider("asosiy", Reply(error=ErrorKind.UNAVAILABLE))
    fallback = provider("zaxira", Reply(error=ErrorKind.RATE_LIMITED))
    gw, _ = gateway(primary, fallback, max_retries=1)
    with pytest.raises(AllProvidersFailed) as error:
        await gw.generate(REQUEST)
    assert error.value.kind is ErrorKind.RATE_LIMITED
    assert [a.provider for a in error.value.attempts] == ["asosiy", "asosiy", "zaxira", "zaxira"]


async def test_zaxira_berilmagan_bolsa_asosiy_xatosi_qaytadi() -> None:
    gw, _ = gateway(provider("asosiy", Reply(error=ErrorKind.AUTH)))
    with pytest.raises(AllProvidersFailed) as error:
        await gw.generate(REQUEST)
    assert error.value.kind is ErrorKind.AUTH


async def test_har_bir_chaqiruv_qayd_etiladi_provayder_model_tokenlar_kechikish() -> None:
    log = Log()
    primary = provider("asosiy", Reply(error=ErrorKind.UNAVAILABLE))
    fallback = provider("zaxira", Reply(text="uch so'zli javob"))
    gw, _ = gateway(primary, fallback, max_retries=0, log=log)
    await gw.generate(REQUEST)
    assert [(a.provider, a.outcome) for a in log.attempts] == [("asosiy", "unavailable"), ("zaxira", "ok")]
    success = log.attempts[-1]
    assert success.model == "zaxira-model"
    assert success.input_tokens == 1 and success.output_tokens == 3
    assert success.latency_ms >= 0
    assert log.attempts[0].input_tokens == 0 and log.attempts[0].output_tokens == 0


# ----------------------------------------------------------------------------------------- stream


async def test_oqim_bolaklar_va_yakuniy_natija() -> None:
    gw, _ = gateway(provider("asosiy", Reply(text="bir ikki uch")))
    text, final = await stream_all(gw)
    assert text == "bir ikki uch" == final.result.text
    assert final.fallback_used is False


async def test_oqim_boshlanmasdan_xato_bolsa_zaxiraga_otiladi() -> None:
    primary = provider("asosiy", Reply(error=ErrorKind.UNAVAILABLE))
    fallback = provider("zaxira", Reply(text="zaxira oqimi"))
    gw, _ = gateway(primary, fallback, max_retries=0)
    text, final = await stream_all(gw)
    assert text == "zaxira oqimi"
    assert final.fallback_used is True and final.result.provider == "zaxira"


async def test_oqim_boshlanmasdan_vaqtinchalik_xatoda_qayta_uriniladi() -> None:
    primary = provider("asosiy", Reply(error=ErrorKind.RATE_LIMITED), Reply(text="ikkinchi urinish"))
    gw, sleeps = gateway(primary, max_retries=1)
    text, final = await stream_all(gw)
    assert text == "ikkinchi urinish"
    assert [a.outcome for a in final.attempts] == ["rate_limited", "ok"]
    assert sleeps.seconds == [0.5]


async def test_oqim_ortasida_uzilsa_boshqa_modelga_otilmaydi() -> None:
    # Ikki modelning matni bitta javob sifatida ulanmaydi.
    primary = provider(
        "asosiy", Reply(text="bir ikki uch tort", error=ErrorKind.UNAVAILABLE, fail_after_chunks=2)
    )
    fallback = provider("zaxira", Reply(text="zaxira oqimi"))
    gw, _ = gateway(primary, fallback, max_retries=2)
    received = ""
    with pytest.raises(StreamInterrupted) as error:
        async for event in gw.stream(REQUEST):
            assert isinstance(event, TextDelta)
            received += event.text
    assert received == "bir ikki"
    assert error.value.kind is ErrorKind.UNAVAILABLE
    assert len(primary.calls) == 1
    assert fallback.calls == []


async def test_oqimda_hodisa_kutish_vaqt_chegarasi() -> None:
    primary = provider("asosiy", Reply(text="kech", delay=5.0))
    gw, _ = gateway(primary, timeout=0.05, max_retries=0)
    with pytest.raises(AllProvidersFailed) as error:
        await stream_all(gw)
    assert error.value.kind is ErrorKind.TIMEOUT


async def test_oqimda_notogri_sorov_zaxiraga_otilmaydi() -> None:
    primary = provider("asosiy", Reply(error=ErrorKind.INVALID_REQUEST))
    fallback = provider("zaxira", Reply(text="zaxira oqimi"))
    gw, _ = gateway(primary, fallback)
    with pytest.raises(AllProvidersFailed):
        await stream_all(gw)
    assert fallback.calls == []
