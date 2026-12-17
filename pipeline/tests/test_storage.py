from pathlib import Path

import pytest

from audio_scraper.storage import CLIPS, RUN, JsonStore, UnreadableArtifactError, episode_dir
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
