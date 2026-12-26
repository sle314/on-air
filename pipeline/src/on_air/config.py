from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

from on_air.params import AnalysisParams
from on_air.recognition.acrcloud import Credentials

# Matches compose.yaml; set AUDIO_SCRAPER_DATABASE_URL for any other database.
LOCAL_DATABASE_URL = "postgresql://audio_scraper:audio_scraper@localhost:5440/audio_scraper"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="AUDIO_SCRAPER_", env_nested_delimiter="__", env_file=".env", frozen=True
    )

    data_dir: Path = Path("data")
    shows_dir: Path = Path("shows")
    bands_dir: Path = Path("bands")
    # Artists matching can't place, set by hand: see the file itself.
    artists_file: Path = Path("artists.toml")
    recognizer_interval_s: float = 2.0
    database_url: SecretStr = SecretStr(LOCAL_DATABASE_URL)
    # Only for `pipeline-login`, which gives database_url's login the schema.
    admin_database_url: SecretStr | None = None
    # Clips of songs never indexed score at most ~4; repeats score ~130 (median).
    index_min_score: int = 20
    # Every Nth clip the index answers is checked with Shazam too; 0 turns it off.
    index_audit_every: int = 10
    analysis: AnalysisParams = AnalysisParams()
    # Where the site runs and the REFRESH_TOKEN it was given; with both, load refreshes it.
    site_url: str | None = None
    site_refresh_token: SecretStr | None = None
    # A paid recognizer to compare with Shazam (AUDIO_SCRAPER_ACRCLOUD__HOST, __ACCESS_KEY and
    # __SECRET), and how many requests it may be sent in all, kept under the trial's 1,000.
    acrcloud: Credentials | None = None
    acrcloud_budget: int = 900
    acrcloud_interval_s: float = 0.6
    # A setlist.fm API key; its standard plan allows 2 requests a second and 1,440 a day.
    setlistfm_api_key: SecretStr | None = None
    setlistfm_interval_s: float = 0.6
    setlistfm_daily_budget: int = 1400
    # A personal access token from Discogs, to find artists no other service knows.
    discogs_token: SecretStr | None = None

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
    def compare_dir(self) -> Path:
        return self.data_dir / "compare"

    @property
    def pace_dir(self) -> Path:
        return self.data_dir / "pace"

    @property
    def listings_dir(self) -> Path:
        return self.data_dir / "shows"

    def show_file(self, slug: str) -> Path:
        return self.shows_dir / f"{slug}.toml"

    @property
    def setlists_dir(self) -> Path:
        """setlist.fm's own files: the versions a refresh checks, and a sync's pages."""
        return self.data_dir / "setlists"

    @property
    def concerts_dir(self) -> Path:
        """Every band's concerts, one plain file each, whichever service listed them."""
        return self.data_dir / "concerts"

    @property
    def albums_dir(self) -> Path:
        """Every band's studio albums, one plain file each, whichever service listed them."""
        return self.data_dir / "albums"

    def band_file(self, slug: str) -> Path:
        return self.bands_dir / f"{slug}.toml"
