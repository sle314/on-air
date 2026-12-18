import shutil
from collections.abc import Sequence
from pathlib import Path

import numpy as np
import pytest
from yt_dlp.utils import DownloadError

from audio_scraper.audio.ffmpeg import FFmpegError
from audio_scraper.config import Settings
from audio_scraper.domain.models import ClipResult, Episode, Match, TrackPlay
from audio_scraper.fingerprint.index import FingerprintIndex, IndexEntry
from audio_scraper.params import AnalysisParams
from audio_scraper.recognition.index_answers import answered_by_dropped
from audio_scraper.services import learning as learning_module
from audio_scraper.services.analyze import analyze_episode
from audio_scraper.services.learning import (
    Learned,
    Scanned,
    learn,
    learn_from_runs,
    matched_stretches,
    origin_of,
    unlearned,
)
from audio_scraper.services.report import render_report
from audio_scraper.storage import CLIPS
from tests.conftest import make_context
from tests.factories import CLIP_S, STEP_S, clips, episode, play, track
from tests.fakes import FakeRecognizer, FakeSource, no_progress

PARAMS = AnalysisParams(step_s=20, clip_s=12, stride=1)
SONGS = ["a", "a", "a", "b", "b"]


def show_episode(name: str) -> Episode:
    update = {"url": f"fake://{name}", "external_id": f"/{name}/"}
    return episode(f"Show {name}").model_copy(update=update)


FIRST, SECOND = show_episode("first"), show_episode("second")


@pytest.fixture(autouse=True)
def _music(monkeypatch: pytest.MonkeyPatch, music_file: Path) -> None:
    monkeypatch.setattr(FakeSource, "audio_file", music_file)


async def run(settings: Settings, found: Episode, answers: Sequence[str | None]):
    recognizer = FakeRecognizer(answers)
    context = make_context(settings, FakeSource([FIRST, SECOND]), recognizer, local_first=True)
    result = await analyze_episode(context, found, PARAMS, no_progress)
    return result, recognizer, context


async def test_a_repeat_is_recognised_without_the_remote_recognizer(settings: Settings) -> None:
    first, _, context = await run(settings, FIRST, SONGS)
    assert len(context.index) == len(first.plays) == 2
    second, recognizer, _ = await run(settings, SECOND, [])
    assert recognizer.calls == 0
    assert [p.track.key for p in second.plays] == ["a", "b"]
    assert "- Clips recognised from our own index, without Shazam: 5" in render_report(second)


async def test_reanalysing_an_episode_adds_nothing_twice(settings: Settings) -> None:
    await run(settings, FIRST, SONGS)
    _, _, context = await run(settings, FIRST, [])
    assert len(context.index) == 2


async def test_learn_from_runs_indexes_episodes_analysed_before(settings: Settings) -> None:
    recognizer = FakeRecognizer(SONGS)
    context = make_context(settings, FakeSource([FIRST]), recognizer)
    await analyze_episode(context, FIRST, PARAMS, no_progress)
    for indexed in settings.index_dir.glob("*"):
        indexed.unlink()
    fresh = make_context(settings, FakeSource([FIRST]), FakeRecognizer([]))
    assert (await learn_from_runs(fresh)).recordings == 2
    assert (await learn_from_runs(fresh)).recordings == 0


async def _analyse_both_with_shazam_only(settings: Settings) -> None:
    for found in (FIRST, SECOND):
        context = make_context(settings, FakeSource([FIRST, SECOND]), FakeRecognizer(SONGS))
        await analyze_episode(context, found, PARAMS, no_progress)


async def _forget_and_relearn(settings: Settings, audio: object) -> Learned:
    for indexed in settings.index_dir.glob("*"):
        indexed.unlink()
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(FakeSource, "audio", audio)
        fresh = make_context(settings, FakeSource([FIRST, SECOND]), FakeRecognizer([]))
        return await learn_from_runs(fresh)


async def test_index_deletes_only_audio_it_downloaded(settings: Settings, music_file: Path) -> None:
    await _analyse_both_with_shazam_only(settings)
    settings.audio_dir.mkdir(parents=True)
    kept = Path(shutil.copy(music_file, settings.audio_dir / "kept.wav"))
    downloaded = settings.audio_dir / "site" / "first.wav"

    async def audio(_source: FakeSource, episode: Episode, _target: Path) -> Path:
        if episode.url == SECOND.url:
            return kept
        downloaded.parent.mkdir(exist_ok=True)
        return Path(shutil.copy(music_file, downloaded))

    assert await _forget_and_relearn(settings, audio) == Learned(
        recordings=4, unreadable=0, unfetched=0
    )
    assert kept.exists()
    assert not downloaded.exists()


async def test_index_skips_an_episode_it_cannot_fetch(
    settings: Settings, music_file: Path, caplog: pytest.LogCaptureFixture
) -> None:
    await _analyse_both_with_shazam_only(settings)

    async def audio(_source: FakeSource, episode: Episode, _target: Path) -> Path:
        if episode.url == SECOND.url:
            raise DownloadError(episode.url)
        return music_file

    assert await _forget_and_relearn(settings, audio) == Learned(
        recordings=2, unreadable=0, unfetched=1
    )
    assert [r.message for r in caplog.records if r.levelname == "WARNING"] == [
        "index_episode_skipped"
    ]


def test_a_song_the_index_answered_is_not_learned_again(tmp_path: Path) -> None:
    newer = play("a").model_copy(update={"end_s": 100.0})
    known = ClipResult(
        offset_s=20,
        length_s=12,
        match=Match(
            track=newer.track.model_copy(update={"genre": "Soul"}), skew=0, recognized_by="index"
        ),
    )
    index = FingerprintIndex(tmp_path, min_score=20)
    noise = np.random.default_rng(1).standard_normal(16_000 * 5).astype(np.float32)
    index.add(IndexEntry(track=newer.track, origin="elsewhere@0"), noise)
    assert unlearned(index, Scanned(FIRST, [known], [newer], step_s=20)) == []


async def test_a_rerun_with_other_settings_adds_no_duplicates(settings: Settings) -> None:
    await _analyse_both_with_shazam_only(settings)
    context = make_context(settings, FakeSource([FIRST, SECOND]), FakeRecognizer([]))
    stricter = PARAMS.with_overrides(min_hits=1)
    await analyze_episode(context, FIRST, stricter, no_progress)
    assert len(context.index) == 4


async def test_a_song_played_twice_is_learned_once(settings: Settings) -> None:
    context = make_context(
        settings, FakeSource([FIRST]), FakeRecognizer(["a", "a", None, "a", "a"])
    )
    twice = PARAMS.with_overrides(max_gap=0)
    result = await analyze_episode(context, FIRST, twice, no_progress)
    assert [play.track.key for play in result.plays] == ["a", "a"]
    assert len(context.index) == 1


def test_only_stretches_of_matching_clips_are_learned() -> None:
    sequence = clips("a", "a", None, "a", "b", "a")
    whole = TrackPlay(track=track("a"), start_s=0, end_s=6 * STEP_S, hits=4)
    assert matched_stretches(whole, sequence, STEP_S) == [
        (0, STEP_S + CLIP_S),
        (3 * STEP_S, 3 * STEP_S + CLIP_S),
        (5 * STEP_S, 5 * STEP_S + CLIP_S),
    ]


async def test_one_undecodable_stretch_does_not_stop_the_rest(
    settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    real = learning_module.extract_clip

    async def flaky(audio: Path, offset_s: float, length_s: float) -> bytes:
        if offset_s == 0:
            raise FFmpegError(str(offset_s))
        return await real(audio, offset_s, length_s)

    monkeypatch.setattr(learning_module, "extract_clip", flaky)
    _, _, context = await run(settings, FIRST, SONGS)
    assert len(context.index) == 1


async def test_a_play_the_index_answered_is_relearned_after_a_rebuild(settings: Settings) -> None:
    await run(settings, FIRST, SONGS)
    await run(settings, SECOND, [])
    for indexed in settings.index_dir.glob("*"):
        indexed.unlink()
    fresh = make_context(settings, FakeSource([FIRST, SECOND]), FakeRecognizer([]))
    assert (await learn_from_runs(fresh)).recordings == 2
    assert len(fresh.index) == 2


def test_a_recording_shazam_had_to_help_with_is_learned(tmp_path: Path) -> None:
    song = track("a")
    by_index = ClipResult(
        offset_s=0, length_s=12, match=Match(track=song, skew=0, recognized_by="index")
    )
    by_shazam = ClipResult(
        offset_s=20, length_s=12, match=Match(track=song, skew=0, recognized_by="shazam")
    )
    whole = TrackPlay(track=song, start_s=0, end_s=32, hits=2)
    index = FingerprintIndex(tmp_path, min_score=20)
    noise = np.random.default_rng(1).standard_normal(16_000 * 5).astype(np.float32)
    index.add(IndexEntry(track=song, origin="elsewhere@0"), noise)
    assert unlearned(index, Scanned(FIRST, [by_index, by_shazam], [whole], step_s=20)) == [whole]


def test_a_clip_missing_from_the_scan_breaks_a_stretch() -> None:
    sequence = clips("a", "a", "a")
    del sequence[1]
    whole = TrackPlay(track=track("a"), start_s=0, end_s=3 * STEP_S, hits=2)
    assert matched_stretches(whole, sequence, STEP_S) == [
        (0, CLIP_S),
        (2 * STEP_S, 2 * STEP_S + CLIP_S),
    ]


def test_one_song_cannot_block_another_at_the_same_time() -> None:
    assert origin_of(FIRST, 120, "shazam:a") != origin_of(FIRST, 120, "shazam:b")


async def test_index_skips_a_run_it_cannot_read(
    settings: Settings, caplog: pytest.LogCaptureFixture
) -> None:
    await _analyse_both_with_shazam_only(settings)
    for indexed in settings.index_dir.glob("*"):
        indexed.unlink()
    damaged = next(settings.runs_dir.glob("*/*/plays.json"))
    damaged.write_text("[{")
    fresh = make_context(settings, FakeSource([FIRST, SECOND]), FakeRecognizer([]))
    assert await learn_from_runs(fresh) == Learned(recordings=2, unreadable=1, unfetched=0)
    assert [r.message for r in caplog.records if r.levelname == "WARNING"] == [
        "index_run_unreadable"
    ]


async def test_index_reads_a_damaged_clip_cache_as_missing(
    settings: Settings, caplog: pytest.LogCaptureFixture
) -> None:
    await _analyse_both_with_shazam_only(settings)
    for indexed in settings.index_dir.glob("*"):
        indexed.unlink()
    damaged = next(settings.runs_dir.glob(f"*/*/{CLIPS.filename}"))
    damaged.write_text("[{")
    fresh = make_context(settings, FakeSource([FIRST, SECOND]), FakeRecognizer([]))
    assert (await learn_from_runs(fresh)).unreadable == 0
    assert [r.message for r in caplog.records if r.levelname == "WARNING"] == ["cache_file_damaged"]


def _index_answered(offset: float, key: str, origin: str) -> ClipResult:
    match = Match(track=track(key), skew=0, recognized_by="index", index_origin=origin)
    return ClipResult(offset_s=offset, length_s=CLIP_S, match=match)


async def test_answers_of_a_dropped_recording_are_not_learned(
    tmp_path: Path, music_file: Path
) -> None:
    index = FingerprintIndex(tmp_path, min_score=20)
    index.settle("dropped", "a")
    wrong = [_index_answered(n * STEP_S, "a", "dropped") for n in range(3)]
    play_a = TrackPlay(track=track("a"), start_s=0, end_s=3 * STEP_S, hits=3)
    assert await learn(index, Scanned(FIRST, wrong, [play_a], STEP_S), music_file) == 0
    assert len(index) == 0


async def test_a_play_with_nothing_to_learn_is_not_tried_again(
    tmp_path: Path, silent_file: Path
) -> None:
    index = FingerprintIndex(tmp_path, min_score=20)
    scanned = Scanned(FIRST, clips("a", "a"), [play("a")], STEP_S)
    assert await learn(index, scanned, silent_file) == 0
    assert unlearned(index, scanned) == []
    assert unlearned(FingerprintIndex.load(tmp_path, 20), scanned) == []


def test_an_answer_whose_recording_is_only_missing_is_still_trusted(tmp_path: Path) -> None:
    index = FingerprintIndex(tmp_path, min_score=20)
    answered = _index_answered(0, "a", "unreadable@0")
    assert not answered_by_dropped(answered, index)


async def test_a_play_is_not_settled_after_an_error_or_with_no_stretches(
    tmp_path: Path, music_file: Path
) -> None:
    index = FingerprintIndex(tmp_path, min_score=20)
    lone = Scanned(FIRST, clips("a"), [play("a")], STEP_S)
    assert await learn(index, lone, tmp_path / "missing.wav") == 0
    assert unlearned(index, lone) == [play("a")]
    index.settle("dropped", "a")
    untrusted = Scanned(FIRST, [_index_answered(0, "a", "dropped")], [play("a")], STEP_S)
    await learn(index, untrusted, music_file)
    assert index.tried_origins_of("a") == {"dropped"}


async def test_index_ignores_clips_left_by_runs_with_another_step(settings: Settings) -> None:
    await _analyse_both_with_shazam_only(settings)
    for indexed in settings.index_dir.glob("*"):
        indexed.unlink()
    for cache in settings.runs_dir.glob("*/*/clips.json"):
        stale = ClipResult(offset_s=10, length_s=12, match=Match(track=track("z"), skew=0))
        cached = CLIPS.adapter.validate_json(cache.read_bytes())
        cache.write_bytes(CLIPS.adapter.dump_json([*cached, stale]))
    fresh = make_context(settings, FakeSource([FIRST, SECOND]), FakeRecognizer([]))
    assert (await learn_from_runs(fresh)).recordings == 4
