from pathlib import Path

import pytest

from on_air.recognition.clip_cache import ClipCache
from on_air.storage import CLIPS, JsonStore
from tests.factories import clips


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
