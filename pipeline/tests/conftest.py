import asyncio
import subprocess
from collections.abc import Iterator
from pathlib import Path

import pytest
import stamina

from on_air.config import Settings
from on_air.context import Context
from on_air.fingerprint.index import FingerprintIndex
from on_air.recognition.base import Recognizer
from on_air.recognition.local import IndexRecognizer, LocalFirst
from on_air.sources.base import Source
from on_air.sources.registry import SourceRegistry
from tests.fakes import FakeSource

TONE_SECONDS = 100
# Two seeded-noise "songs" of this length make up the music file, back to back.
SONG_SECONDS = 50


@pytest.fixture(autouse=True)
def _no_retry_backoff() -> None:
    stamina.set_testing(True, attempts=3)


@pytest.fixture(autouse=True)
def _no_hand_set_artists(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Settings read from the environment would otherwise take the checked-in files: the
    artists file, and the band files, whose albums a load would ask MusicBrainz for."""
    monkeypatch.setenv("AUDIO_SCRAPER_ARTISTS_FILE", str(tmp_path / "artists.toml"))
    monkeypatch.setenv("AUDIO_SCRAPER_BANDS_DIR", str(tmp_path / "bands"))


@pytest.fixture
def real_retries(monkeypatch: pytest.MonkeyPatch) -> Iterator[list[float]]:
    """Retries as configured in the code, with the waits recorded instead of slept."""
    slept: list[float] = []

    async def sleep(delay_s: float) -> None:
        slept.append(delay_s)

    monkeypatch.setattr(asyncio, "sleep", sleep)
    with stamina.set_testing(False):
        yield slept


@pytest.fixture(scope="session")
def audio_file(tmp_path_factory: pytest.TempPathFactory) -> Path:
    path = tmp_path_factory.mktemp("audio") / "tone.ogg"
    subprocess.run(  # noqa: S603
        ["ffmpeg", "-v", "error", "-f", "lavfi", "-i", f"sine=duration={TONE_SECONDS}", str(path)],  # noqa: S607
        check=True,
    )
    return path


@pytest.fixture(scope="session")
def silent_file(tmp_path_factory: pytest.TempPathFactory) -> Path:
    path = tmp_path_factory.mktemp("audio") / "silence.wav"
    silence = ["-f", "lavfi", "-i", "anullsrc=r=16000:cl=mono", "-t", "200", str(path)]
    subprocess.run(["ffmpeg", "-v", "error", *silence], check=True)  # noqa: S603, S607
    return path


@pytest.fixture(scope="session")
def music_file(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """Unlike a pure tone, seeded noise has distinct, repeatable fingerprints."""
    path = tmp_path_factory.mktemp("audio") / "music.wav"
    songs = [f"anoisesrc=d={SONG_SECONDS}:c=pink:r=16000:seed={seed}" for seed in (1, 2)]
    subprocess.run(  # noqa: S603
        [  # noqa: S607
            "ffmpeg", "-v", "error", "-f", "lavfi", "-i", songs[0], "-f", "lavfi", "-i", songs[1],
            "-filter_complex", "concat=n=2:v=0:a=1", str(path),
        ],
        check=True,
    )  # fmt: skip
    return path


@pytest.fixture(autouse=True)
def no_env_file(monkeypatch: pytest.MonkeyPatch) -> None:
    """Settings would otherwise read a developer's real .env from the working directory."""
    monkeypatch.setattr(Settings, "model_config", {**Settings.model_config, "env_file": None})


@pytest.fixture(autouse=True)
def no_site_to_refresh(monkeypatch: pytest.MonkeyPatch) -> None:
    """A developer's environment may name a real site, which no test may refresh."""
    monkeypatch.setenv("AUDIO_SCRAPER_SITE_URL", "")
    monkeypatch.setenv("AUDIO_SCRAPER_SITE_REFRESH_TOKEN", "")


@pytest.fixture
def fake_source_audio(monkeypatch: pytest.MonkeyPatch, audio_file: Path) -> None:
    monkeypatch.setattr(FakeSource, "audio_file", audio_file)


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return Settings(
        data_dir=tmp_path / "data",
        shows_dir=Path(__file__).parents[1] / "shows",
        bands_dir=tmp_path / "bands",
    )


def make_context(
    settings: Settings, source: Source, recognizer: Recognizer, *, local_first: bool = False
) -> Context:
    index = FingerprintIndex.load(settings.index_dir, settings.index_min_score)
    chain = LocalFirst(IndexRecognizer(index), recognizer) if local_first else recognizer
    return Context(
        settings=settings, sources=SourceRegistry([source]), recognizer=chain, index=index
    )
