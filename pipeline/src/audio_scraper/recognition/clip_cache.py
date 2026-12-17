from collections.abc import Iterable
from operator import attrgetter

from audio_scraper.domain.models import ClipResult, ClipStatus
from audio_scraper.storage import CLIPS, JsonStore


class ClipCache:
    """Recognized clips saved as they come, so no clip is asked about twice. It keeps clips
    of every length it was asked at, by start and length."""

    def __init__(self, store: JsonStore, clips: Iterable[ClipResult]) -> None:
        self._store = store
        self._clips = {(clip.offset_s, clip.length_s): clip for clip in clips}

    def of_length(self, clip_s: float) -> dict[float, ClipResult]:
        return {offset: clip for (offset, length), clip in self._clips.items() if length == clip_s}

    def keep(self, clip: ClipResult) -> bool:
        """Saves a recognized clip not kept yet; failed and inferred ones are never kept."""
        key = (clip.offset_s, clip.length_s)
        if clip.status is not ClipStatus.RECOGNIZED or key in self._clips:
            return False
        self._clips[key] = clip
        self._store.write(
            CLIPS, sorted(self._clips.values(), key=attrgetter("offset_s", "length_s"))
        )
        return True
