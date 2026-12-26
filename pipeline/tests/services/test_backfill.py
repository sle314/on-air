import shutil
from datetime import date
from pathlib import Path

import pytest
from yt_dlp.utils import DownloadError

from on_air.audio.ffmpeg import FFmpegError
from on_air.config import Settings
from on_air.domain.models import Episode
from on_air.fingerprint.index import FingerprintIndex
from on_air.params import AnalysisParams
from on_air.recognition import lookup
from on_air.recognition.base import RecognizerUnavailableError
from on_air.services.backfill import (
    FAILURES,
    GIVE_UP_AFTER,
    BackfillOptions,
    FailedTries,
    FailureLog,
    Why,
    backfill,
    newest_first,
)
from on_air.storage import CLIPS, RUN, JsonStore, episode_dir
from tests.conftest import make_context
from tests.factories import episode
from tests.fakes import FAIL, FakeRecognizer, FakeSource

PARAMS = AnalysisParams(step_s=20, clip_s=12, stride=1)
CLIPS_PER_EPISODE = 5
UNAVAILABLE = "video unavailable"


def show_episode(day: int) -> Episode:
    found = episode(f"Show - {day:02}.12.2026.", f"2026-12-{day:02}T12:00:00Z")
    update = {
        "url": f"fake://{day}",
        "external_id": f"/show-{day}/",
        "aired_on": date(2026, 12, day),
    }
    return found.model_copy(update=update)


EPISODES = [show_episode(4), show_episode(18), show_episode(11)]


class Recorder:
    def __init__(self) -> None:
        self.episodes: list[str] = []

    def episode(self, episode: Episode, index: int, total: int) -> None:
        self.episodes.append(f"{episode.url} {index}/{total}")

    def clips(self, done: int, total: int) -> None:
        pass


@pytest.fixture(autouse=True)
def _copied_audio(monkeypatch: pytest.MonkeyPatch, audio_file: Path) -> None:
    def copy_into(target: Path, name: str) -> Path:
        target.mkdir(parents=True, exist_ok=True)
        return Path(shutil.copy(audio_file, target / f"{name}.ogg"))

    async def download(_source: FakeSource, episode: Episode, target: Path) -> Path:
        return copy_into(target, episode.url.removeprefix("fake://"))

    monkeypatch.setattr(FakeSource, "audio", download)


async def run(
    settings: Settings,
    answers: list[str | None],
    *,
    limit: int | None = None,
    keep_audio: bool = False,
    retry_given_up: bool = False,
):
    context = make_context(settings, FakeSource(EPISODES), FakeRecognizer(answers))
    recorder = Recorder()
    chosen = BackfillOptions(
        params=PARAMS, limit=limit, keep_audio=keep_audio, retry_given_up=retry_given_up
    )
    done = await backfill(context, EPISODES, chosen, recorder)
    return done, recorder


def test_newest_first_orders_by_air_date_else_by_upload() -> None:
    undated = episode(published="2026-12-15T12:00:00Z").model_copy(update={"url": "fake://15"})
    found = newest_first([*EPISODES, undated])
    assert [e.url for e in found] == ["fake://18", "fake://15", "fake://11", "fake://4"]


async def test_backfill_goes_newest_first_and_deletes_audio(settings: Settings) -> None:
    done, recorder = await run(settings, ["a", "a", None, "b", "b"] * 3)
    results = done.finished
    assert recorder.episodes == ["fake://18 1/3", "fake://11 2/3", "fake://4 3/3"]
    assert all(not result.audio.exists() for result in results)
    assert all(len(result.plays) == 2 for result in results)
    assert [r.episode.aired_on.day for r in results if r.episode.aired_on] == [18, 11, 4]
    assert set(done.why.values()) == {Why(new=True)}


async def test_backfill_skips_finished_episodes_and_honours_limit(settings: Settings) -> None:
    await run(settings, ["a"] * CLIPS_PER_EPISODE, limit=1)
    _, recorder = await run(settings, ["a"] * CLIPS_PER_EPISODE, limit=1)
    assert recorder.episodes == ["fake://11 1/1"]


async def test_episode_with_failed_clips_keeps_audio_and_is_redone(settings: Settings) -> None:
    done, _ = await run(settings, ["a", FAIL, "a", "b", "b"], limit=1)
    (result,) = done.finished
    assert result.audio.exists()
    again, recorder = await run(settings, [None], limit=1)
    assert recorder.episodes == ["fake://18 1/1"]
    assert again.why["fake://18"] == Why(failed=1)


async def test_audio_that_cant_be_cut_is_dropped_to_be_downloaded_again(
    settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    cut = lookup.extract_clip

    async def damaged(_path: Path, _offset_s: float, _length_s: float) -> bytes:
        raise FFmpegError

    monkeypatch.setattr(lookup, "extract_clip", damaged)
    done, _ = await run(settings, [], limit=1)
    (result,) = done.finished
    assert (result.failed_clips, result.undecodable_clips) == (CLIPS_PER_EPISODE,) * 2
    assert not result.audio.exists()
    monkeypatch.setattr(lookup, "extract_clip", cut)
    _, recorder = await run(settings, ["a"] * CLIPS_PER_EPISODE, limit=1)
    assert recorder.episodes == ["fake://18 1/1"]


async def test_keep_audio_keeps_it(settings: Settings) -> None:
    done, _ = await run(settings, ["a"] * CLIPS_PER_EPISODE, limit=1, keep_audio=True)
    (result,) = done.finished
    assert result.audio.exists()


async def test_changed_settings_redo_an_episode(settings: Settings) -> None:
    await run(settings, ["a"] * CLIPS_PER_EPISODE, limit=1)
    context = make_context(settings, FakeSource(EPISODES), FakeRecognizer(["a"] * 9))
    options = BackfillOptions(params=PARAMS.model_copy(update={"clip_s": 10}), limit=1)
    recorder = Recorder()
    done = await backfill(context, EPISODES, options, recorder)
    assert recorder.episodes == ["fake://18 1/1"]
    assert done.why["fake://18"] == Why(settings_changed=True)


async def test_an_outage_keeps_the_episodes_finished_before_it(settings: Settings) -> None:
    done, recorder = await run(settings, ["a"] * CLIPS_PER_EPISODE + [FAIL] * 3)
    assert [result.episode.url for result in done.finished] == ["fake://18"]
    assert isinstance(done.outage, RecognizerUnavailableError)
    assert recorder.episodes == ["fake://18 1/3", "fake://11 2/3"]


async def test_an_unreachable_episode_is_skipped(
    settings: Settings,
    monkeypatch: pytest.MonkeyPatch,
    audio_file: Path,
    caplog: pytest.LogCaptureFixture,
) -> None:
    async def audio(_source: FakeSource, episode: Episode, _target: Path) -> Path:
        if episode.url == "fake://18":
            raise DownloadError(episode.url)
        return audio_file

    monkeypatch.setattr(FakeSource, "audio", audio)
    done, recorder = await run(settings, ["a"] * CLIPS_PER_EPISODE * 2)
    assert len(recorder.episodes) == 3
    assert [result.episode.url for result in done.finished] == ["fake://11", "fake://4"]
    assert [skipped.episode.url for skipped in done.skipped] == ["fake://18"]
    assert done.skipped[0].reason == "fake://18"
    warned = [
        (r.message, r.__dict__.get("url")) for r in caplog.records if r.levelname == "WARNING"
    ]
    assert warned == [("backfill_episode_skipped", "fake://18")]


async def test_an_episode_no_source_can_open_is_skipped(settings: Settings) -> None:
    moved = EPISODES[1].model_copy(update={"url": "/no/longer/here.mp3"})
    context = make_context(
        settings, FakeSource(EPISODES), FakeRecognizer(["a"] * CLIPS_PER_EPISODE * 2)
    )
    done = await backfill(
        context, [EPISODES[0], moved, EPISODES[2]], BackfillOptions(params=PARAMS), Recorder()
    )
    assert [result.episode.url for result in done.finished] == ["fake://11", "fake://4"]
    assert [skipped.episode.url for skipped in done.skipped] == ["/no/longer/here.mp3"]


async def test_an_episode_with_an_unreadable_record_is_redone(
    settings: Settings, caplog: pytest.LogCaptureFixture
) -> None:
    done, _ = await run(settings, ["a"] * CLIPS_PER_EPISODE, limit=1)
    (result,) = done.finished
    (episode_dir(settings.runs_dir, result.episode) / RUN.filename).write_text("{")
    again, recorder = await run(settings, ["a"] * CLIPS_PER_EPISODE, limit=1)
    assert recorder.episodes == ["fake://18 1/1"]
    assert again.why["fake://18"] == Why(unreadable=True)
    assert [r.message for r in caplog.records if r.levelname == "WARNING"] == ["run_unreadable"]


async def test_an_episode_holding_answers_since_dropped_asks_only_those_again(
    settings: Settings,
) -> None:
    done, _ = await run(settings, ["a"] * CLIPS_PER_EPISODE, limit=1)
    (result,) = done.finished
    store = JsonStore(episode_dir(settings.runs_dir, result.episode))
    first, *rest = store.read(CLIPS) or []
    assert first.match
    wrong = first.match.model_copy(update={"recognized_by": "index", "index_origin": "dropped"})
    store.write(CLIPS, [first.model_copy(update={"match": wrong}), *rest])
    # As a run that dropped the fingerprint itself saved it: that clip counted as failed too.
    record = store.read(RUN)
    assert record
    store.write(RUN, record.model_copy(update={"failed": 1, "failed_at": (first.offset_s,)}))
    FingerprintIndex.load(settings.index_dir, settings.index_min_score).settle("dropped", "a")
    # One answer only: the clip asked again, which this time matches nothing.
    again, recorder = await run(settings, [None], limit=1)
    assert recorder.episodes == ["fake://18 1/1"]
    assert again.why["fake://18"] == Why(dropped=1)
    _, recorder = await run(settings, ["a"] * CLIPS_PER_EPISODE, limit=1)
    assert recorder.episodes == ["fake://11 1/1"]


async def test_an_episode_whose_id_names_no_safe_folder_is_never_analysed(
    settings: Settings, caplog: pytest.LogCaptureFixture
) -> None:
    unsafe = EPISODES[1].model_copy(update={"external_id": "%2E%2E"})
    context = make_context(
        settings, FakeSource(EPISODES), FakeRecognizer(["a"] * CLIPS_PER_EPISODE * 2)
    )
    done = await backfill(
        context, [EPISODES[0], unsafe, EPISODES[2]], BackfillOptions(params=PARAMS), Recorder()
    )
    assert [result.episode.url for result in done.finished] == ["fake://11", "fake://4"]
    assert done.skipped == []
    assert [skipped.episode.external_id for skipped in done.given_up] == ["%2E%2E"]
    assert "episode_id_unsafe" in [r.message for r in caplog.records]


async def test_an_episode_that_keeps_failing_is_given_up_until_asked_again(
    settings: Settings, monkeypatch: pytest.MonkeyPatch, audio_file: Path
) -> None:
    broken = True

    async def audio(_source: FakeSource, episode: Episode, _target: Path) -> Path:
        if episode.url == "fake://18" and broken:
            raise DownloadError(UNAVAILABLE)
        return audio_file

    monkeypatch.setattr(FakeSource, "audio", audio)
    for _ in range(GIVE_UP_AFTER):
        done, _ = await run(settings, [], limit=1)
        assert [skipped.episode.url for skipped in done.skipped] == ["fake://18"]

    done, recorder = await run(settings, ["a"] * CLIPS_PER_EPISODE, limit=1)
    assert recorder.episodes == ["fake://11 1/1"]
    assert done.skipped == []
    assert [(s.episode.url, s.reason) for s in done.given_up] == [("fake://18", UNAVAILABLE)]

    broken = False
    done, _ = await run(settings, ["a"] * CLIPS_PER_EPISODE * 2, retry_given_up=True)
    assert [result.episode.url for result in done.finished] == ["fake://18", "fake://4"]
    assert done.given_up == []


async def test_a_success_forgets_the_failures_before_it(
    settings: Settings, monkeypatch: pytest.MonkeyPatch, audio_file: Path
) -> None:
    failing = True

    async def audio(_source: FakeSource, episode: Episode, _target: Path) -> Path:
        if episode.url == "fake://18" and failing:
            raise DownloadError(UNAVAILABLE)
        return audio_file

    monkeypatch.setattr(FakeSource, "audio", audio)
    for _ in range(GIVE_UP_AFTER - 1):
        await run(settings, [], limit=1)
    failing = False
    done, _ = await run(settings, ["a"] * CLIPS_PER_EPISODE, limit=1)
    assert [result.episode.url for result in done.finished] == ["fake://18"]
    assert JsonStore(settings.data_dir).read(FAILURES) == {}


def test_backfills_running_at_once_keep_each_others_failures(settings: Settings) -> None:
    first = FailureLog(JsonStore(settings.data_dir))
    second = FailureLog(JsonStore(settings.data_dir))
    first.failed("fake://4", UNAVAILABLE)
    second.failed("fake://11", UNAVAILABLE)
    second.failed("fake://4", "gone")
    assert JsonStore(settings.data_dir).read(FAILURES) == {
        "fake://4": FailedTries(tries=2, reason="gone"),
        "fake://11": FailedTries(tries=1, reason=UNAVAILABLE),
    }
    first.succeeded("fake://11")
    assert list(first.read()) == ["fake://4"]
