import pytest

from on_air.config import Settings


def point_commands_at(url: str, settings: Settings, monkeypatch: pytest.MonkeyPatch) -> None:
    """The commands read their settings from the environment."""
    monkeypatch.setenv("AUDIO_SCRAPER_DATABASE_URL", url)
    monkeypatch.setenv("AUDIO_SCRAPER_DATA_DIR", str(settings.data_dir))
    monkeypatch.setenv("AUDIO_SCRAPER_SHOWS_DIR", str(settings.shows_dir))
    monkeypatch.setenv("AUDIO_SCRAPER_BANDS_DIR", str(settings.bands_dir))
