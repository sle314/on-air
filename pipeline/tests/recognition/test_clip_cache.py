from pathlib import Path

import pytest

from audio_scraper.recognition.clip_cache import ClipCache
from audio_scraper.storage import CLIPS, JsonStore
from tests.factories import clips


class CountingStore(JsonStore):
    def __init__(self, root: Path) -> None:
        super().__init__(root)
        self.writes = 0

    def write_bytes(self, filename: str, data: bytes) -> Path:
        self.writes += 1
        return super().write_bytes(filename, data)


def test_clips_are_saved_together_not_one_write_each(tmp_path: Path) -> None:
    store = CountingStore(tmp_path)
    found = clips("a", "b", "c", "d")
    with ClipCache(store, []) as cache:
        for clip in found:
            cache.keep(clip)
    assert store.writes == 1
    assert store.read(CLIPS) == found


def test_an_interrupted_scan_keeps_the_clips_it_recognized(tmp_path: Path) -> None:
    store = JsonStore(tmp_path)
    found = clips("a", None, "b")

    def scan() -> None:
        with ClipCache(store, []) as cache:
            for clip in found:
                cache.keep(clip)
            raise KeyboardInterrupt

    with pytest.raises(KeyboardInterrupt):
        scan()
    assert store.read(CLIPS) == found
