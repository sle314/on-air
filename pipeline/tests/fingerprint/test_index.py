import subprocess
from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path

import numpy as np
import pytest
from tests.conftest import SONG_SECONDS
from tests.factories import track

from audio_scraper.fingerprint import index as index_module
from audio_scraper.fingerprint.index import (
    FORMAT_FILE,
    SETTLED_FILE,
    FingerprintIndex,
    IndexEntry,
)
from audio_scraper.fingerprint.landmarks import (
    FFT_SIZE,
    FORMAT,
    HOP,
    KEEP_ONE_IN,
    MAX_DT,
    landmarks,
    thinned,
)

MIN_SCORE = 20


@pytest.fixture(scope="module")
def samples(music_file: Path) -> np.ndarray:
    raw = subprocess.run(  # noqa: S603
        ["ffmpeg", "-v", "error", "-i", str(music_file), "-f", "f32le", "pipe:1"],  # noqa: S607
        capture_output=True,
        check=True,
    ).stdout
    return np.frombuffer(raw, dtype=np.float32)


def seconds(samples: np.ndarray, start: float, end: float) -> np.ndarray:
    return samples[int(start * 16_000) : int(end * 16_000)]


def entry(key: str, origin: str = "ep@0") -> IndexEntry:
    return IndexEntry(track=track(key), origin=origin)


@pytest.fixture
def index(tmp_path: Path, samples: np.ndarray) -> FingerprintIndex:
    index = FingerprintIndex(tmp_path, MIN_SCORE)
    index.add(entry("a", "ep@0"), seconds(samples, 0, SONG_SECONDS))
    return index


def test_recognises_a_clip_from_inside_an_indexed_recording(
    index: FingerprintIndex, samples: np.ndarray
) -> None:
    found = index.identify(seconds(samples, 17.3, 29.3))
    assert found is not None
    assert found.track.key == "a"


def test_never_matches_a_recording_it_has_not_indexed(
    index: FingerprintIndex, samples: np.ndarray
) -> None:
    assert index.identify(seconds(samples, SONG_SECONDS + 10, SONG_SECONDS + 22)) is None


@pytest.mark.usefixtures("index")
def test_reloads_from_disk(tmp_path: Path, samples: np.ndarray) -> None:
    reloaded = FingerprintIndex.load(tmp_path, MIN_SCORE)
    assert len(reloaded) == 1
    assert reloaded.tried_origins_of("a") == {"ep@0"}
    found = reloaded.identify(seconds(samples, 5, 17))
    assert found is not None
    assert found.track.key == "a"


def test_adds_each_origin_once(index: FingerprintIndex, samples: np.ndarray) -> None:
    assert not index.add(entry("a", "ep@0"), seconds(samples, 0, SONG_SECONDS))
    assert len(index) == 1


def test_picks_the_right_recording_among_several(
    index: FingerprintIndex, samples: np.ndarray
) -> None:
    index.add(entry("b", "ep@50"), seconds(samples, SONG_SECONDS, 2 * SONG_SECONDS))
    found = index.identify(seconds(samples, SONG_SECONDS + 20, SONG_SECONDS + 32))
    assert found is not None
    assert found.track.key == "b"


@pytest.mark.usefixtures("index")
def test_empty_index_and_silence_give_nothing(tmp_path: Path, samples: np.ndarray) -> None:
    assert FingerprintIndex(tmp_path / "empty", MIN_SCORE).identify(seconds(samples, 0, 12)) is None
    silence = np.zeros(16_000 * 12, dtype=np.float32)
    assert len(landmarks(silence)) == 0
    assert FingerprintIndex.load(tmp_path, MIN_SCORE).identify(silence) is None
    too_short = np.ones(FFT_SIZE - 1, dtype=np.float32)
    assert FingerprintIndex.load(tmp_path, MIN_SCORE).identify(too_short) is None


def test_an_unreadable_entry_is_skipped(tmp_path: Path, samples: np.ndarray) -> None:
    index = FingerprintIndex(tmp_path, MIN_SCORE)
    index.add(entry("a"), seconds(samples, 0, SONG_SECONDS))
    index.add(entry("b", "ep@50"), seconds(samples, SONG_SECONDS, 2 * SONG_SECONDS))
    next(tmp_path.glob("a-*.json")).write_text('{"track": {')
    reloaded = FingerprintIndex.load(tmp_path, MIN_SCORE)
    assert len(reloaded) == 1
    assert (reloaded.holds("a"), reloaded.holds("b")) == (False, True)


def test_a_track_key_with_dots_reloads(tmp_path: Path, samples: np.ndarray) -> None:
    index = FingerprintIndex(tmp_path, MIN_SCORE)
    index.add(entry("v1.2.3"), seconds(samples, 0, SONG_SECONDS))
    assert len(FingerprintIndex.load(tmp_path, MIN_SCORE)) == 1


def test_forgets_a_recording_found_wrong(tmp_path: Path, samples: np.ndarray) -> None:
    index = FingerprintIndex(tmp_path, MIN_SCORE)
    index.add(entry("a"), seconds(samples, 0, SONG_SECONDS))
    index.forget("unknown")
    index.forget("ep@0")
    assert len(index) == 0
    assert index.identify(seconds(samples, 5, 17)) is None
    assert sorted(path.name for path in tmp_path.iterdir() if path.suffix != ".lock") == [
        FORMAT_FILE,
        SETTLED_FILE,
    ]
    reloaded = FingerprintIndex.load(tmp_path, MIN_SCORE)
    assert not reloaded.add(entry("a"), seconds(samples, 0, SONG_SECONDS))
    assert reloaded.tried_origins_of("a") == {"ep@0"}


def test_audio_with_nothing_to_fingerprint_is_not_added(tmp_path: Path) -> None:
    index = FingerprintIndex(tmp_path, MIN_SCORE)
    assert not index.add(entry("a"), np.zeros(16_000 * 5, dtype=np.float32))
    assert len(index) == 0


def test_a_failed_save_while_forgetting_keeps_the_index_consistent(
    tmp_path: Path,
    samples: np.ndarray,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    index = FingerprintIndex(tmp_path, MIN_SCORE)
    index.add(entry("a"), seconds(samples, 0, SONG_SECONDS))
    index.add(entry("b", "ep@50"), seconds(samples, SONG_SECONDS, 2 * SONG_SECONDS))

    def full_disk(*_: object) -> None:
        raise OSError

    monkeypatch.setattr(index, "settle", full_disk)
    index.forget("ep@0")
    assert [r.message for r in caplog.records] == ["index_forget_unsaved"]
    assert (len(index), index.holds("a"), index.holds("b")) == (1, False, True)
    assert index.identify(seconds(samples, 5, 17)) is None
    found = index.identify(seconds(samples, SONG_SECONDS + 5, SONG_SECONDS + 17))
    assert found is not None
    assert found.track.key == "b"


@pytest.mark.parametrize("content", ["{", '["a"]', '{"origin": 1}'])
def test_a_damaged_settled_file_is_ignored(tmp_path: Path, content: str) -> None:
    (tmp_path / SETTLED_FILE).write_text(content)
    assert FingerprintIndex.load(tmp_path, MIN_SCORE).tried_origins_of("a") == frozenset()


def test_a_dropped_recording_left_on_disk_is_not_loaded(
    tmp_path: Path, samples: np.ndarray
) -> None:
    index = FingerprintIndex(tmp_path, MIN_SCORE)
    index.add(entry("a"), seconds(samples, 0, SONG_SECONDS))
    index.settle("ep@0", "a")
    reloaded = FingerprintIndex.load(tmp_path, MIN_SCORE)
    assert len(reloaded) == 0
    assert reloaded.settled("ep@0")


def test_recognises_a_quieter_noisier_copy(index: FingerprintIndex, samples: np.ndarray) -> None:
    clip = seconds(samples, 17.3, 29.3)
    hiss = np.random.default_rng(7).standard_normal(len(clip)).astype(np.float32)
    quieter = 0.3 * clip + 0.03 * float(np.std(clip)) * hiss
    found = index.identify(quieter.astype(np.float32))
    assert found is not None
    assert found.track.key == "a"


def test_recognises_a_clip_starting_between_two_analysis_frames(
    index: FingerprintIndex, samples: np.ndarray
) -> None:
    half_hop_s = HOP / 2 / 16_000
    found = index.identify(seconds(samples, 17.3 + half_hop_s, 29.3 + half_hop_s))
    assert found is not None
    assert found.track.key == "a"


def test_landmarks_keep_the_same_quarter_of_hashes_every_time(samples: np.ndarray) -> None:
    clip = seconds(samples, 0, 12)
    first, again = landmarks(clip), landmarks(clip)
    assert len(first) > 0
    assert np.array_equal(first.hashes, again.hashes)
    assert np.array_equal(first.times, again.times)
    assert np.all(thinned(first.hashes))
    assert np.all(np.diff(first.times) >= 0)


def test_thinning_keeps_about_one_pair_in_n_at_every_time_step() -> None:
    dts = np.arange(1, MAX_DT + 1)
    freqs, dfs = np.meshgrid(np.arange(0, 512, 4), np.arange(1, 128), indexing="ij")
    hashes = (freqs.ravel()[:, None] << 15 | dfs.ravel()[:, None] << 7 | dts[None, :]).ravel()
    kept = thinned(hashes)
    assert abs(kept.mean() - 1 / KEEP_ONE_IN) < 0.01
    kept_dts = hashes[kept] & 0x7F
    assert np.any(kept_dts % 4)
    share = np.bincount(kept_dts, minlength=MAX_DT + 1)[1:] / (len(hashes) / MAX_DT)
    assert np.all(np.abs(share - 1 / KEEP_ONE_IN) < 0.05)


def test_concurrent_settles_keep_both(tmp_path: Path) -> None:
    first = FingerprintIndex.load(tmp_path, MIN_SCORE)
    second = FingerprintIndex.load(tmp_path, MIN_SCORE)
    first.settle("ep@0", "a")
    second.settle("ep@60", "b")
    reloaded = FingerprintIndex.load(tmp_path, MIN_SCORE)
    assert reloaded.settled("ep@0")
    assert reloaded.settled("ep@60")


def test_an_index_fingerprinted_the_old_way_is_set_aside(
    tmp_path: Path, samples: np.ndarray, caplog: pytest.LogCaptureFixture
) -> None:
    old = FingerprintIndex(tmp_path, MIN_SCORE)
    old.add(entry("a", "ep@0"), seconds(samples, 0, SONG_SECONDS))
    old.settle("ep@60", "b")
    (tmp_path / FORMAT_FILE).unlink()

    reloaded = FingerprintIndex.load(tmp_path, MIN_SCORE)
    assert len(reloaded) == 0
    assert reloaded.settled("ep@60")
    assert len(list((tmp_path / "stale-format-1").iterdir())) == 2
    assert (tmp_path / FORMAT_FILE).read_text() == str(FORMAT)
    assert "index_format_stale" in [r.message for r in caplog.records]
    assert reloaded.add(entry("a", "ep@0"), seconds(samples, 0, SONG_SECONDS))
    assert len(FingerprintIndex.load(tmp_path, MIN_SCORE)) == 1


def test_a_file_gone_while_setting_aside_is_skipped(
    tmp_path: Path, samples: np.ndarray, monkeypatch: pytest.MonkeyPatch
) -> None:
    old = FingerprintIndex(tmp_path, MIN_SCORE)
    old.add(entry("a", "ep@0"), seconds(samples, 0, SONG_SECONDS))
    (tmp_path / FORMAT_FILE).unlink()
    replace = Path.replace

    def vanish_npz_first(path: Path, target: Path) -> Path:
        if path.suffix == ".npz":
            path.unlink()
        return replace(path, target)

    monkeypatch.setattr(Path, "replace", vanish_npz_first)
    assert len(FingerprintIndex.load(tmp_path, MIN_SCORE)) == 0
    assert [p.suffix for p in (tmp_path / "stale-format-1").iterdir()] == [".json"]
    assert (tmp_path / FORMAT_FILE).read_text() == str(FORMAT)


def test_a_loader_waiting_on_another_set_aside_moves_nothing(
    tmp_path: Path, samples: np.ndarray, monkeypatch: pytest.MonkeyPatch
) -> None:
    lock = index_module.file_lock

    @contextmanager
    def other_process_finishes_first(path: Path) -> Generator[None]:
        fresh = FingerprintIndex(tmp_path, MIN_SCORE)
        monkeypatch.setattr(index_module, "file_lock", lock)
        fresh.add(entry("a", "ep@0"), seconds(samples, 0, SONG_SECONDS))
        with lock(path):
            yield

    monkeypatch.setattr(index_module, "file_lock", other_process_finishes_first)
    assert len(FingerprintIndex.load(tmp_path, MIN_SCORE)) == 1
    assert not (tmp_path / "stale-format-1").exists()
