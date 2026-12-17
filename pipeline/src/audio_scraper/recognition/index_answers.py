from collections.abc import Iterable

from audio_scraper.domain.models import ClipResult, ClipStatus, Match
from audio_scraper.fingerprint.index import FingerprintIndex
from audio_scraper.recognition.local import AUDITED, INDEX


def from_index(match: Match | None) -> bool:
    return match is not None and match.recognized_by in {INDEX, AUDITED}


def answered_by_dropped(clip: ClipResult, index: FingerprintIndex) -> bool:
    """Answered from a recording the index settled. Only one dropped after an audit can have
    answered: the other settled ones were never added. A recording merely missing from the
    index, say unreadable, does not make its answers wrong."""
    origin = clip.match.index_origin if clip.match else None
    return origin is not None and index.settled(origin)


def revoke_dropped(clips: Iterable[ClipResult], index: FingerprintIndex) -> list[ClipResult]:
    """Answers from a recording since dropped as wrong become failures, to be asked again."""
    failed = {"match": None, "status": ClipStatus.FAILED}
    return [
        clip.model_copy(update=failed) if answered_by_dropped(clip, index) else clip
        for clip in clips
    ]


def answered_by_index(clips: Iterable[ClipResult]) -> int:
    """Inferred clips copy their neighbour's match, but the index was never asked about them."""
    return sum(clip.status is ClipStatus.RECOGNIZED and from_index(clip.match) for clip in clips)
