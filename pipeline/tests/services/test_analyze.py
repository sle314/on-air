from datetime import date

import pytest

from on_air.audio.ffmpeg import FFmpegError
from on_air.config import Settings
from on_air.domain.models import ClipStatus, Match
from on_air.fingerprint.index import FingerprintIndex
from on_air.recognition.base import RecognizerUnavailableError
from on_air.services import analyze as analyze_module
from on_air.services.analyze import analyze
from on_air.services.report import render_report
from on_air.storage import CLIPS, EPISODE, EVALUATION, PLAYS, RUN, JsonStore, episode_dir
from tests.conftest import make_context
from tests.factories import SCAN_ANSWERS, SCAN_PARAMS, SCAN_URL, reference, track
from tests.fakes import FAIL, FakeRecognizer, FakeSource, no_progress

pytestmark = pytest.mark.usefixtures("fake_source_audio")


async def run(settings: Settings, recognizer: FakeRecognizer, url: str = SCAN_URL):
    source = FakeSource(reference=[reference("Artist", "Song a", 0), reference("X", "Gone")])
    log: list[tuple[int, int]] = []
    context = make_context(settings, source, recognizer)
    result = await analyze(context, url, SCAN_PARAMS, lambda done, total: log.append((done, total)))
    return result, log


async def test_analyze_builds_plays_evaluation_and_report(settings: Settings) -> None:
    result, log = await run(settings, FakeRecognizer(SCAN_ANSWERS))
    assert [(p.track.key, p.start_s, p.hits) for p in result.plays] == [("a", 0, 2), ("b", 60, 2)]
    assert result.evaluation is not None
    assert (result.evaluation.recall, result.evaluation.precision) == (0.5, 0.5)
    assert log[0] == (0, 5)
    assert log[-1] == (5, 5)
    store = JsonStore(episode_dir(settings.runs_dir, result.episode))
    assert len(store.read(CLIPS) or []) == 5
    assert len(store.read(PLAYS) or []) == 2
    assert store.read(EVALUATION) == result.evaluation
    report = render_report(result)
    assert "- Clips with a match: 4/5 (80%)" in report
    assert "| 0:01:00 | Artist | Song b | 2 |" in report
    assert "- Recall: 50% (1 found)" in report
    assert "- X - Gone" in report
    assert "- 0:01:00 Artist - Song b (2 hits)" in report


async def test_analyze_resumes_from_cached_clips(settings: Settings) -> None:
    await run(settings, FakeRecognizer(SCAN_ANSWERS))
    again = FakeRecognizer([])
    result, log = await run(settings, again)
    assert again.calls == 0
    assert len(result.plays) == 2
    assert log == [(5, 5)]


@pytest.mark.parametrize("url", ["fake://no-reference", "fake://broken-reference"])
async def test_without_a_reference_the_analysis_is_kept_unevaluated(
    settings: Settings, url: str
) -> None:
    result, _ = await run(settings, FakeRecognizer(SCAN_ANSWERS), url)
    assert result.evaluation is None
    assert len(result.plays) == 2
    assert "Compared with" not in render_report(result)


async def test_cache_keeps_results_for_other_clip_lengths(settings: Settings) -> None:
    await run(settings, FakeRecognizer(SCAN_ANSWERS))
    longer = SCAN_PARAMS.with_overrides(clip_s=15)
    context = make_context(settings, FakeSource(), FakeRecognizer(SCAN_ANSWERS))
    await analyze(context, SCAN_URL, longer, no_progress)
    again = FakeRecognizer([])
    await run(settings, again)
    assert again.calls == 0


async def test_failed_clips_are_reported_and_retried_next_run(settings: Settings) -> None:
    result, _ = await run(settings, FakeRecognizer(["a", "a", FAIL, "b", "b"]))
    assert [clip.failed for clip in result.clips] == [False, False, True, False, False]
    assert "- Clips that failed, retried on the next run: 1" in render_report(result)
    retry = FakeRecognizer([None])
    again, _ = await run(settings, retry)
    assert retry.calls == 1
    assert not any(clip.failed for clip in again.clips)


async def test_scan_stops_when_the_recognizer_keeps_failing(settings: Settings) -> None:
    with pytest.raises(RecognizerUnavailableError):
        await run(settings, FakeRecognizer(["a", FAIL, FAIL, FAIL, "b"]))
    resumed = FakeRecognizer([None, None, None, "b"])
    result, _ = await run(settings, resumed)
    assert resumed.calls == 4
    assert [clip.track.key if clip.track else None for clip in result.clips] == [
        "a",
        None,
        None,
        None,
        "b",
    ]


async def test_stride_skips_clips_inside_a_song_and_never_caches_them(settings: Settings) -> None:
    recognizer = FakeRecognizer(["a", "a", "b", "b"])
    context = make_context(settings, FakeSource(), recognizer)
    params = SCAN_PARAMS.model_copy(update={"stride": 2})
    result = await analyze(context, SCAN_URL, params, no_progress)
    assert recognizer.calls == 4
    assert result.clips[1].status is ClipStatus.INFERRED
    assert "- Clips skipped inside a song: 1" in render_report(result)
    store = JsonStore(episode_dir(settings.runs_dir, result.episode))
    assert len(store.read(CLIPS) or []) == 4


async def test_analysing_a_url_keeps_the_air_date_its_show_gave_the_episode(
    settings: Settings,
) -> None:
    first, _ = await run(settings, FakeRecognizer(SCAN_ANSWERS))
    store = JsonStore(episode_dir(settings.runs_dir, first.episode))
    store.write(EPISODE, first.episode.model_copy(update={"aired_on": date(2026, 1, 4)}))
    again, _ = await run(settings, FakeRecognizer([]))
    assert again.episode.aired_on == date(2026, 1, 4)
    assert store.read(EPISODE) == again.episode
    (store.root / EPISODE.filename).write_text("{")
    damaged, _ = await run(settings, FakeRecognizer([]))
    assert damaged.episode.aired_on is None


async def test_a_rerun_without_reference_drops_the_old_evaluation(settings: Settings) -> None:
    first, _ = await run(settings, FakeRecognizer(SCAN_ANSWERS))
    store = JsonStore(episode_dir(settings.runs_dir, first.episode))
    assert store.read(EVALUATION) is not None
    await run(settings, FakeRecognizer([]), "fake://broken-reference")
    assert store.read(EVALUATION) is None


async def test_a_failure_to_index_keeps_the_scan(
    settings: Settings, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    async def broken(*_: object) -> int:
        message = "decode failed"
        raise FFmpegError(message)

    monkeypatch.setattr(analyze_module, "learn", broken)
    result, _ = await run(settings, FakeRecognizer(SCAN_ANSWERS))
    assert JsonStore(episode_dir(settings.runs_dir, result.episode)).read(RUN) is not None
    assert [r.message for r in caplog.records if r.levelname == "WARNING"] == [
        "index_learning_skipped"
    ]


async def test_a_damaged_clip_cache_means_a_rescan(
    settings: Settings, caplog: pytest.LogCaptureFixture
) -> None:
    first, _ = await run(settings, FakeRecognizer(SCAN_ANSWERS))
    run_dir = episode_dir(settings.runs_dir, first.episode)
    (run_dir / CLIPS.filename).write_text("[{")
    again = FakeRecognizer(SCAN_ANSWERS)
    result, _ = await run(settings, again)
    assert again.calls == 5
    assert len(result.plays) == 2
    assert [kept.read_text() for kept in run_dir.glob(f"{CLIPS.filename}.*.damaged")] == ["[{"]
    assert [r.message for r in caplog.records if r.levelname == "WARNING"] == [
        "cache_file_damaged",
        "cache_file_set_aside",
    ]


class DroppedRecording:
    """Answers like the index did, from a recording it has since dropped as wrong."""

    name = "fake"

    async def recognize(self, _audio: bytes, /) -> Match | None:
        return Match(track=track("a"), skew=0, recognized_by="index", index_origin="dropped")


async def test_answers_of_a_dropped_recording_are_asked_again(settings: Settings) -> None:
    context = make_context(settings, FakeSource(), DroppedRecording())
    context.index.settle("dropped", "a")
    first = await analyze(context, SCAN_URL, SCAN_PARAMS, no_progress)
    record = JsonStore(episode_dir(settings.runs_dir, first.episode)).read(RUN)
    assert record is not None
    assert record.failed == 5
    assert record.failed_at == tuple(clip.offset_s for clip in first.clips)
    again = FakeRecognizer(SCAN_ANSWERS)
    await run(settings, again)
    assert again.calls == 5
    settled = FakeRecognizer([])
    await run(settings, settled)
    assert settled.calls == 0


class DroppedMidScan:
    """Answers the first clip from the index, then drops that fingerprint as a later spot
    check would; the recognition service answers the rest, then that first clip again."""

    name = "fake"

    def __init__(self) -> None:
        self.index: FingerprintIndex | None = None
        self.service = FakeRecognizer(["a", None, "b", "b", "a"])

    async def recognize(self, audio: bytes, /) -> Match | None:
        assert self.index is not None
        if not self.index.settled("checked-later"):
            self.index.settle("checked-later", "a")
            return Match(
                track=track("a"), skew=0, recognized_by="index", index_origin="checked-later"
            )
        return await self.service.recognize(audio)


async def test_a_clip_whose_fingerprint_the_scan_dropped_is_asked_again_in_the_same_run(
    settings: Settings,
) -> None:
    recognizer = DroppedMidScan()
    context = make_context(settings, FakeSource(), recognizer)
    recognizer.index = context.index
    result = await analyze(context, SCAN_URL, SCAN_PARAMS, no_progress)
    assert result.failed_clips == 0
    assert recognizer.service.calls == 5
    assert [(p.track.key, p.start_s) for p in result.plays] == [("a", 0), ("b", 60)]


async def test_a_rerun_cut_short_leaves_the_episode_unanalysed(
    settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    first, _ = await run(settings, FakeRecognizer(SCAN_ANSWERS))
    store = JsonStore(episode_dir(settings.runs_dir, first.episode))

    async def cut_short(*_: object) -> list[object]:
        raise ConnectionResetError

    monkeypatch.setattr(analyze_module, "_reference", cut_short)
    with pytest.raises(ConnectionResetError):
        await run(settings, FakeRecognizer([]))
    assert store.read(PLAYS) is not None
    assert store.read(RUN) is None
