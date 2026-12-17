from pathlib import Path

import pytest

from audio_scraper.storage import (
    CLIPS,
    RUN,
    Autosave,
    JsonStore,
    UnreadableArtifactError,
    UnsafeEpisodeIdError,
    episode_dir,
)
from tests.factories import clips, episode


def test_a_damaged_file_is_unreadable_not_missing(tmp_path: Path) -> None:
    store = JsonStore(tmp_path)
    assert store.read(RUN) is None
    (tmp_path / RUN.filename).write_text('{"params": ')
    with pytest.raises(UnreadableArtifactError):
        store.read(RUN)


def test_json_store_round_trips_and_defaults(tmp_path: Path) -> None:
    store = JsonStore(tmp_path / "run")
    assert store.read(CLIPS) is None
    store.write(CLIPS, clips("a", None))
    assert store.read(CLIPS) == clips("a", None)


def test_episode_dir_is_readable(tmp_path: Path) -> None:
    found = episode().model_copy(update={"external_id": "/user/joki%C4%87a-1/"})
    assert episode_dir(tmp_path, found) == tmp_path / "mixcloud" / "user__jokića-1"


def test_json_store_leaves_no_partial_files_behind(tmp_path: Path) -> None:
    store = JsonStore(tmp_path)
    store.write(CLIPS, clips("a"))
    store.write(CLIPS, clips("b"))
    assert [p.name for p in tmp_path.iterdir()] == ["clips.json"]


def test_a_damaged_cache_file_reads_as_missing_and_is_set_aside_not_overwritten(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    store = JsonStore(tmp_path)
    (tmp_path / CLIPS.filename).write_text("[{")
    assert store.read_cache(CLIPS) is None
    assert store.damaged == {CLIPS.filename}
    store.write(CLIPS, clips("a"))
    assert store.read(CLIPS) == clips("a")
    [kept] = tmp_path.glob(f"{CLIPS.filename}.*.damaged")
    assert kept.read_text() == "[{"
    assert store.damaged == set()
    assert [r.message for r in caplog.records] == ["cache_file_damaged", "cache_file_set_aside"]


class Saves:
    def __init__(self) -> None:
        self.count = 0
        self.now = 0.0

    def save(self) -> None:
        self.count += 1

    def clock(self) -> float:
        return self.now


def test_autosave_saves_every_few_changes_or_seconds() -> None:
    saves = Saves()
    with Autosave(saves.save, every=3, interval_s=5, clock=saves.clock) as autosave:
        for _ in range(7):
            autosave.changed()
        assert saves.count == 2
        saves.now = 5
        autosave.changed()
        assert saves.count == 3
    assert saves.count == 3


def test_autosave_saves_what_is_left_when_interrupted() -> None:
    saves = Saves()

    def run() -> None:
        with Autosave(saves.save, clock=saves.clock) as autosave:
            autosave.changed()
            raise KeyboardInterrupt

    with pytest.raises(KeyboardInterrupt):
        run()
    assert saves.count == 1


@pytest.mark.parametrize("external_id", ["..", ".", "/../", "%2E%2E", "%2e%2e/", "", "%2F"])
def test_an_episode_id_never_names_a_folder_outside_its_source(
    tmp_path: Path, external_id: str
) -> None:
    unsafe = episode().model_copy(update={"external_id": external_id})
    with pytest.raises(UnsafeEpisodeIdError):
        episode_dir(tmp_path, unsafe)


def test_an_episode_id_with_dots_inside_is_kept(tmp_path: Path) -> None:
    dotted = episode().model_copy(update={"external_id": "/user/../set..1/"})
    assert episode_dir(tmp_path, dotted) == tmp_path / "mixcloud" / "user__..__set..1"
