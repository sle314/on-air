import logging
import sys
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from pathlib import Path

import pytest
from typer.testing import CliRunner

from audio_scraper.cli import app, runtime
from audio_scraper.cli.logs import ExtraFormatter
from audio_scraper.config import Settings
from audio_scraper.context import Context
from audio_scraper.recognition.base import RecognizerUnavailableError
from tests.conftest import make_context
from tests.factories import episode
from tests.fakes import FakeRecognizer, FakeSource

runner = CliRunner()
SHOW_EPISODES = [
    episode("GLAZBENI KURIKULUM - 04.12.2026.", "2026-12-04T12:00:00Z").model_copy(
        update={"url": "fake://04", "external_id": "/show-04/"}
    ),
    episode("GLAZBENI KURIKULUM - 18.12.2026.", "2026-12-18T12:00:00Z").model_copy(
        update={"url": "fake://18", "external_id": "/show-18/"}
    ),
]


@pytest.fixture(autouse=True)
def fake_runtime(monkeypatch: pytest.MonkeyPatch, settings: Settings, audio_file: Path) -> Settings:
    source = FakeSource(SHOW_EPISODES)
    source.name = "mixcloud"

    @asynccontextmanager
    async def open_context(_settings: Settings) -> AsyncGenerator[Context]:
        yield make_context(settings, source, FakeRecognizer(["a", "a", None, "b", "b"]))

    monkeypatch.setattr(runtime, "open_context", open_context)
    monkeypatch.setattr(FakeSource, "audio_file", audio_file)
    monkeypatch.chdir(settings.shows_dir.parent)
    monkeypatch.setenv("AUDIO_SCRAPER_DATA_DIR", str(settings.data_dir))
    return settings


def test_episodes_lists_show_and_missing_weeks(fake_runtime: Settings) -> None:
    result = runner.invoke(app, ["episodes", "glazbeni-kurikulum"])
    assert result.exit_code == 0, result.output
    assert "2026-12-11" in result.output
    assert (fake_runtime.listings_dir / "glazbeni-kurikulum" / "episodes.json").exists()


def test_analyze_prints_and_saves_report(fake_runtime: Settings) -> None:
    result = runner.invoke(app, ["analyze", "fake://no-reference", "--step", "20"])
    assert result.exit_code == 0, result.output
    assert "Song b" in result.output
    assert list(fake_runtime.runs_dir.rglob("report.md"))


@pytest.mark.parametrize("option", ["--step", "--clip", "--min-hits"])
def test_analyze_rejects_non_positive_options(option: str) -> None:
    result = runner.invoke(app, ["analyze", "fake://x", option, "0"])
    assert result.exit_code == 2


def test_analyze_explains_a_recognizer_outage(monkeypatch: pytest.MonkeyPatch) -> None:
    async def outage(*_args: object) -> None:
        raise RecognizerUnavailableError(FakeRecognizer.name)

    monkeypatch.setattr(sys.modules["audio_scraper.cli.analyze"], "analyze_episode", outage)
    result = runner.invoke(app, ["analyze", "fake://x"])
    assert result.exit_code == 1
    assert "progress is saved" in result.output


def test_backfill_analyses_newest_first_and_summarises(fake_runtime: Settings) -> None:
    result = runner.invoke(app, ["backfill", "glazbeni-kurikulum", "--limit", "1", "--keep-audio"])
    assert result.exit_code == 0, result.output
    assert "episodes analysed" in result.output
    assert "2026-12-18" in result.output
    assert (fake_runtime.listings_dir / "glazbeni-kurikulum" / "episodes.json").exists()


def test_index_reports_recordings_it_added() -> None:
    assert runner.invoke(app, ["analyze", "fake://no-reference", "--step", "20"]).exit_code == 0
    result = runner.invoke(app, ["index"])
    assert result.exit_code == 0, result.output
    assert "Indexed 0 new recordings." in result.output


def test_listing_is_kept_under_the_show_slug(
    fake_runtime: Settings, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    shows = tmp_path / "shows"
    shows.mkdir()
    (shows / "kurikulum.toml").write_text(
        (fake_runtime.shows_dir / "glazbeni-kurikulum.toml").read_text()
    )
    monkeypatch.setenv("AUDIO_SCRAPER_SHOWS_DIR", str(shows))
    assert runner.invoke(app, ["episodes", "kurikulum"]).exit_code == 0
    assert (fake_runtime.listings_dir / "glazbeni-kurikulum" / "episodes.json").exists()


def test_log_lines_show_their_data() -> None:
    record = logging.makeLogRecord({"msg": "backfill_episode_skipped", "url": "fake://18"})
    assert ExtraFormatter().format(record) == "backfill_episode_skipped url=fake://18"
