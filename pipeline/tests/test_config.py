import pytest

from audio_scraper.config import Settings


def test_the_database_password_never_shows(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AUDIO_SCRAPER_DATABASE_URL", "postgresql://me:hunter2@db/x")
    settings = Settings()
    assert "hunter2" not in repr(settings)
    assert "hunter2" not in str(settings.model_dump())
    assert settings.database_url.get_secret_value() == "postgresql://me:hunter2@db/x"
