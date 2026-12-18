import logging
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
import pytest
import respx
from typer.testing import CliRunner
from yt_dlp.utils import DownloadError

from audio_scraper.cli import analyze as analyze_cli
from audio_scraper.cli import app, runtime
from audio_scraper.cli.logs import ExtraFormatter
from audio_scraper.config import Settings
from audio_scraper.context import Context
from audio_scraper.domain.models import ClipResult, Episode, Match
from audio_scraper.params import AnalysisParams
from audio_scraper.recognition.base import RecognizerUnavailableError
from audio_scraper.runs import RunRecord
from audio_scraper.services import backfill as backfill_service
from audio_scraper.storage import CLIPS, EPISODE, PLAYS, RUN, JsonStore, episode_dir
from tests.conftest import make_context
from tests.factories import episode, play, track
from tests.fakes import FakeRecognizer, FakeSource

pytestmark = pytest.mark.usefixtures("fake_source_audio")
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
def fake_runtime(monkeypatch: pytest.MonkeyPatch, settings: Settings) -> Settings:
    source = FakeSource(SHOW_EPISODES)
    source.name = "mixcloud"

    @asynccontextmanager
    async def open_context(_settings: Settings) -> AsyncGenerator[Context]:
        yield make_context(settings, source, FakeRecognizer(["a", "a", None, "b", "b"]))

    monkeypatch.setattr(runtime, "open_context", open_context)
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

    monkeypatch.setattr(analyze_cli, "analyze_episode", outage)
    result = runner.invoke(app, ["analyze", "fake://x"])
    assert result.exit_code == 1
    assert "progress is saved" in result.output


def test_backfill_analyses_newest_first_and_summarises(fake_runtime: Settings) -> None:
    result = runner.invoke(app, ["backfill", "glazbeni-kurikulum", "--limit", "1", "--keep-audio"])
    assert result.exit_code == 0, result.output
    assert "episodes analysed" in result.output
    assert "2026-12-18" in result.output
    assert (fake_runtime.listings_dir / "glazbeni-kurikulum" / "episodes.json").exists()
    assert "Indexed" not in result.output


def test_backfill_catches_up_the_index_after_the_new_episodes(
    fake_runtime: Settings, monkeypatch: pytest.MonkeyPatch, music_file: Path
) -> None:
    monkeypatch.setattr(FakeSource, "audio_file", music_file)
    analysed_before_the_index(fake_runtime)
    result = runner.invoke(app, ["backfill", "glazbeni-kurikulum", "--keep-audio"])
    assert result.exit_code == 0, result.output
    said = " ".join(result.output.split())
    assert said.index("episodes analysed") < said.index("Indexed 2 new recordings.")


def test_backfill_fails_when_the_catch_up_cannot_read_a_run(fake_runtime: Settings) -> None:
    scanned = episode().model_copy(update={"url": "fake://before-the-index"})
    store = JsonStore(episode_dir(fake_runtime.runs_dir, scanned))
    store.write(EPISODE, scanned)
    (store.root / PLAYS.filename).write_text("{")
    result = runner.invoke(app, ["backfill", "glazbeni-kurikulum", "--keep-audio"])
    assert result.exit_code == 1, result.output
    assert "Could not read 1 runs" in " ".join(result.output.split())


def test_backfill_can_leave_the_index_catch_up_out(
    fake_runtime: Settings, monkeypatch: pytest.MonkeyPatch, music_file: Path
) -> None:
    monkeypatch.setattr(FakeSource, "audio_file", music_file)
    analysed_before_the_index(fake_runtime)
    args = ["backfill", "glazbeni-kurikulum", "--keep-audio", "--no-catch-up-index"]
    result = runner.invoke(app, args)
    assert result.exit_code == 0, result.output
    assert "Indexed" not in result.output


UNAVAILABLE = "video unavailable"


def test_backfill_lists_skipped_episodes_and_fails(monkeypatch: pytest.MonkeyPatch) -> None:
    analyse = FakeSource.audio

    async def audio(source: FakeSource, found: Episode, target: Path) -> Path:
        if found.url == "fake://18":
            raise DownloadError(UNAVAILABLE)
        return await analyse(source, found, target)

    monkeypatch.setattr(FakeSource, "audio", audio)
    result = runner.invoke(app, ["backfill", "glazbeni-kurikulum", "--keep-audio"])
    assert result.exit_code == 1, result.output
    said = " ".join(result.output.split())
    assert "1 episodes analysed" in said
    assert "Skipped 1 episodes" in said
    assert "GLAZBENI KURIKULUM - 18.12.2026.: video unavailable" in said


def test_backfill_shows_what_finished_before_a_recognizer_outage(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def outage(*_args: object) -> None:
        raise RecognizerUnavailableError(FakeRecognizer.name)

    monkeypatch.setattr(backfill_service, "analyze_episode", outage)
    result = runner.invoke(app, ["backfill", "glazbeni-kurikulum"])
    assert result.exit_code == 1, result.output
    said = " ".join(result.output.split())
    assert "0 episodes analysed" in said
    assert "progress is saved" in said
    assert "Indexed" not in said


def analysed_before_the_index(settings: Settings) -> None:
    """A run analysed before the index existed: two songs, each matched on two clips."""
    scanned = episode().model_copy(update={"url": "fake://before-the-index"})
    store = JsonStore(episode_dir(settings.runs_dir, scanned))
    store.write(EPISODE, scanned)
    store.write(
        CLIPS,
        [
            ClipResult(offset_s=offset, length_s=12, match=Match(track=track(key), skew=0))
            for offset, key in ((0, "a"), (20, "a"), (60, "b"), (80, "b"))
        ],
    )
    store.write(PLAYS, [play("a", 0).model_copy(update={"end_s": 32}), play("b", 60)])
    store.write(RUN, RunRecord(params=AnalysisParams(step_s=20), clips=4, failed=0))


def test_index_reports_recordings_it_added(
    fake_runtime: Settings, monkeypatch: pytest.MonkeyPatch, music_file: Path
) -> None:
    monkeypatch.setattr(FakeSource, "audio_file", music_file)
    analysed_before_the_index(fake_runtime)
    result = runner.invoke(app, ["index"])
    assert result.exit_code == 0, result.output
    assert "Indexed 2 new recordings." in result.output
    again = runner.invoke(app, ["index"])
    assert again.exit_code == 0, again.output
    assert "Indexed 0 new recordings." in again.output


def test_index_fails_when_a_run_cannot_be_read(fake_runtime: Settings) -> None:
    scanned = episode().model_copy(update={"url": "fake://before-the-index"})
    store = JsonStore(episode_dir(fake_runtime.runs_dir, scanned))
    store.write(EPISODE, scanned)
    (store.root / PLAYS.filename).write_text("{")
    result = runner.invoke(app, ["index"])
    assert result.exit_code == 1, result.output
    assert "Could not read 1 runs" in " ".join(result.output.split())


def test_index_only_warns_when_audio_cannot_be_fetched(
    fake_runtime: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def gone(_source: FakeSource, episode: Episode, _target: Path) -> Path:
        raise DownloadError(episode.url)

    monkeypatch.setattr(FakeSource, "audio", gone)
    scanned = episode().model_copy(update={"url": "fake://deleted-upload"})
    store = JsonStore(episode_dir(fake_runtime.runs_dir, scanned))
    store.write(EPISODE, scanned)
    store.write(PLAYS, [play("a", 0)])
    result = runner.invoke(app, ["index"])
    assert result.exit_code == 0, result.output
    assert "Could not fetch the audio of 1 episodes" in " ".join(result.output.split())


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


ACRCLOUD = "AUDIO_SCRAPER_ACRCLOUD__"


def test_compare_needs_acrcloud_credentials(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in ("HOST", "ACCESS_KEY", "SECRET"):
        monkeypatch.delenv(ACRCLOUD + name, raising=False)
    result = runner.invoke(app, ["compare", "fake://18"])
    assert result.exit_code == 1, result.output
    assert f"Set {ACRCLOUD}HOST" in result.output


def analysed_for_acrcloud(monkeypatch: pytest.MonkeyPatch, *urls: str) -> respx.Route:
    for url in urls:
        analysed = runner.invoke(app, ["analyze", url, "--step", "20"])
        assert analysed.exit_code == 0, analysed.output
    for name, value in (("HOST", "acr.example"), ("ACCESS_KEY", "key"), ("SECRET", "secret")):
        monkeypatch.setenv(ACRCLOUD + name, value)
    monkeypatch.setenv("AUDIO_SCRAPER_ACRCLOUD_INTERVAL_S", "0")
    return respx.post("https://acr.example/v1/identify").respond(json={"status": {"code": 1001}})


@respx.mock
def test_compare_reports_an_unanalysed_episode_and_compares_the_rest(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    identify = analysed_for_acrcloud(monkeypatch, "fake://18")
    result = runner.invoke(app, ["compare", "fake://04", "fake://18", "--gaps"], terminal_width=200)
    assert result.exit_code == 1, result.output
    assert "Skipped 1 of 2 episodes" in result.output
    assert "GLAZBENI KURIKULUM - 04.12.2026. hasn't been analysed yet" in result.output
    assert "GLAZBENI KURIKULUM - 18.12.2026.: asked ACRCloud" in result.output
    assert "Artist - Song b" in result.output
    assert "requests sent so far: 1 of 900" in result.output
    assert identify.call_count == 1


@respx.mock
def test_compare_skips_an_unreadable_episode_and_compares_the_rest(
    monkeypatch: pytest.MonkeyPatch, fake_runtime: Settings
) -> None:
    analysed_for_acrcloud(monkeypatch, "fake://04", "fake://18")
    damaged = SHOW_EPISODES[0].model_copy(update={"url": "fake://04"})
    (episode_dir(fake_runtime.runs_dir, damaged) / RUN.filename).write_text("{")
    result = runner.invoke(app, ["compare", "fake://04", "fake://18", "--gaps"], terminal_width=200)
    assert result.exit_code == 1, result.output
    assert "Skipped fake://04" in result.output
    assert "GLAZBENI KURIKULUM - 18.12.2026.: asked ACRCloud" in result.output
    assert "Skipped 1 of 2 episodes" in result.output


@respx.mock
def test_compare_stops_when_the_budget_is_spent_and_shows_what_finished(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    identify = analysed_for_acrcloud(monkeypatch, "fake://04", "fake://18")
    monkeypatch.setenv("AUDIO_SCRAPER_ACRCLOUD_BUDGET", "1")
    result = runner.invoke(app, ["compare", "fake://18", "fake://04", "--gaps"], terminal_width=200)
    assert result.exit_code == 1, result.output
    assert "GLAZBENI KURIKULUM - 18.12.2026.: asked ACRCloud" in result.output
    said = " ".join(result.output.split())
    assert "running again won't help" in said
    assert "run this again later" not in said
    assert "Skipped 1 of 2 episodes" in result.output
    assert identify.call_count == 1


@respx.mock
def test_compare_stops_when_acrcloud_refuses_and_shows_what_finished(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    identify = analysed_for_acrcloud(monkeypatch, "fake://04", "fake://18")
    identify.side_effect = [
        httpx.Response(200, json={"status": {"code": 1001}}),
        httpx.Response(200, json={"status": {"code": 3003, "msg": "limit exceeded"}}),
    ]
    result = runner.invoke(app, ["compare", "fake://18", "fake://04", "--gaps"], terminal_width=200)
    assert result.exit_code == 1, result.output
    said = " ".join(result.output.split())
    assert "GLAZBENI KURIKULUM - 18.12.2026.: asked ACRCloud" in said
    assert "acrcloud keeps failing; progress is saved" in said
    assert "Skipped 1 of 2 episodes" in said
