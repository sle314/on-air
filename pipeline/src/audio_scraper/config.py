from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

from audio_scraper.params import AnalysisParams

# Matches compose.yaml; set AUDIO_SCRAPER_DATABASE_URL for any other database.
LOCAL_DATABASE_URL = "postgresql://audio_scraper:audio_scraper@localhost:5440/audio_scraper"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="AUDIO_SCRAPER_", env_nested_delimiter="__", env_file=".env", frozen=True
    )

    data_dir: Path = Path("data")
    shows_dir: Path = Path("shows")
    recognizer_interval_s: float = 2.0
    database_url: str = LOCAL_DATABASE_URL
    # Clips of songs never indexed score at most ~4; repeats score ~130 (median).
    index_min_score: int = 20
    # Every Nth clip the index answers is checked with Shazam too; 0 turns it off.
    index_audit_every: int = 10
    analysis: AnalysisParams = AnalysisParams()
    # Where the site runs and the REFRESH_TOKEN it was given; with both, load refreshes it.
    site_url: str | None = None
    site_refresh_token: SecretStr | None = None

    @property
    def audio_dir(self) -> Path:
        return self.data_dir / "audio"

    @property
    def runs_dir(self) -> Path:
        return self.data_dir / "runs"

    @property
    def index_dir(self) -> Path:
        return self.data_dir / "index"

    @property
    def catalog_dir(self) -> Path:
        return self.data_dir / "catalog"

    @property
    def listings_dir(self) -> Path:
        return self.data_dir / "shows"

    def show_file(self, slug: str) -> Path:
        return self.shows_dir / f"{slug}.toml"
