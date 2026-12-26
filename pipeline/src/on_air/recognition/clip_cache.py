from collections.abc import Callable, Iterable
from operator import attrgetter
from typing import Self

from on_air.domain.models import ClipResult, ClipStatus
from on_air.storage import CLIPS, Autosave, JsonStore


class ClipCache:
    """Recognized clips saved as they come, so no clip is asked about twice. It keeps clips
    of every length it was asked at, by start and length. Use it in a with block, which
    saves what is left unsaved on the way out."""

    def __init__(self, store: JsonStore, clips: Iterable[ClipResult]) -> None:
        self._store = store
        self._clips = {(clip.offset_s, clip.length_s): clip for clip in clips}
        self._autosave = Autosave(self._save)

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *_: object) -> None:
        self._autosave.flush()

    def of_length(self, clip_s: float) -> dict[float, ClipResult]:
        return {offset: clip for (offset, length), clip in self._clips.items() if length == clip_s}

    def discard(self, unwanted: Callable[[ClipResult], bool]) -> None:
        kept = {key: clip for key, clip in self._clips.items() if not unwanted(clip)}
        if len(kept) < len(self._clips):
            self._clips = kept
            self._autosave.changed()

    def keep(self, clip: ClipResult) -> bool:
        """Keeps a recognized clip not kept yet; failed and inferred ones are never kept."""
        key = (clip.offset_s, clip.length_s)
        if clip.status is not ClipStatus.RECOGNIZED or key in self._clips:
            return False
        self._clips[key] = clip
        self._autosave.changed()
        return True

    def _save(self) -> None:
        self._store.write(
            CLIPS, sorted(self._clips.values(), key=attrgetter("offset_s", "length_s"))
        )
