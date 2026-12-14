import subprocess
from pathlib import Path

import numpy as np
import pytest
from tests.conftest import SONG_SECONDS
from tests.factories import track

from audio_scraper.fingerprint.index import SETTLED_FILE, FingerprintIndex, IndexEntry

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
    silence = np.zeros(10, dtype=np.float32)
    assert FingerprintIndex.load(tmp_path, MIN_SCORE).identify(silence) is None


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
    assert [path.name for path in tmp_path.iterdir()] == [SETTLED_FILE]
    reloaded = FingerprintIndex.load(tmp_path, MIN_SCORE)
    assert not reloaded.add(entry("a"), seconds(samples, 0, SONG_SECONDS))
    assert reloaded.tried_origins_of("a") == {"ep@0"}


def test_audio_with_nothing_to_fingerprint_is_not_added(tmp_path: Path) -> None:
    index = FingerprintIndex(tmp_path, MIN_SCORE)
    assert not index.add(entry("a"), np.zeros(16_000 * 5, dtype=np.float32))
    assert len(index) == 0


def test_a_failed_save_while_forgetting_keeps_the_index_consistent(
    tmp_path: Path, samples: np.ndarray, monkeypatch: pytest.MonkeyPatch
) -> None:
    index = FingerprintIndex(tmp_path, MIN_SCORE)
    index.add(entry("a"), seconds(samples, 0, SONG_SECONDS))
    index.add(entry("b", "ep@50"), seconds(samples, SONG_SECONDS, 2 * SONG_SECONDS))

    def full_disk(*_: object) -> None:
        raise OSError

    monkeypatch.setattr(index, "settle", full_disk)
    index.forget("ep@0")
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
    assert reloaded.dropped("ep@0")
