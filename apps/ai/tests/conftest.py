import pytest


@pytest.fixture
def anyio_backend() -> str:
    """Asinxron testlar asyncio ustida yuradi (anyio'ning pytest plagini)."""
    return "asyncio"
