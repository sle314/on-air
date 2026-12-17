import pytest

from audio_scraper.sources.registry import SourceRegistry, UnsupportedSourceError
from tests.fakes import FakeSource


def test_registry_finds_sources_by_name_and_url() -> None:
    source = FakeSource()
    registry = SourceRegistry([source])
    assert registry.by_name("fake") is source
    assert registry.for_url("fake://x") is source
    with pytest.raises(UnsupportedSourceError):
        registry.by_name("other")
    with pytest.raises(UnsupportedSourceError):
        registry.for_url("https://example.com")
