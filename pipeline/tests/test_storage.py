from pathlib import Path

import pytest

from audio_scraper.storage import RUN, JsonStore, UnreadableArtifactError


def test_a_damaged_file_is_unreadable_not_missing(tmp_path: Path) -> None:
    store = JsonStore(tmp_path)
    assert store.read(RUN) is None
    (tmp_path / RUN.filename).write_text('{"params": ')
    with pytest.raises(UnreadableArtifactError):
        store.read(RUN)
