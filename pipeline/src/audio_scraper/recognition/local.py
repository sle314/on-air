import logging
from collections.abc import Callable, Iterable

from audio_scraper.audio.ffmpeg import FFmpegError, decode_samples
from audio_scraper.domain.models import ClipResult, ClipStatus, Match
from audio_scraper.fingerprint.index import FingerprintIndex
from audio_scraper.recognition.base import RecognitionError, Recognizer

LOG = logging.getLogger(__name__)

INDEX = "index"
AUDITED = "index,audited"


def from_index(match: Match | None) -> bool:
    return match is not None and match.recognized_by in {INDEX, AUDITED}


def answered_by_dropped(clip: ClipResult, index: FingerprintIndex) -> bool:
    """A recording merely missing from the index, say unreadable, does not make its answers
    wrong; only one dropped after an audit does."""
    origin = clip.match.index_origin if clip.match else None
    return origin is not None and index.dropped(origin)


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


class IndexRecognizer:
    """Recognises songs already identified once, from our own fingerprints: free and fast."""

    name = INDEX

    def __init__(self, index: FingerprintIndex) -> None:
        self._index = index

    async def recognize(self, audio: bytes, /) -> Match | None:
        try:
            samples = await decode_samples(audio)
        except FFmpegError:
            LOG.warning("index_clip_undecodable", extra={"bytes": len(audio)}, exc_info=True)
            return None
        found = self._index.identify(samples)
        if found is None:
            return None
        return Match(
            track=found.track, skew=0.0, recognized_by=self.name, index_origin=found.origin
        )

    def forget(self, match: Match) -> None:
        if match.index_origin:
            self._index.forget(match.index_origin)


class LocalFirst:
    """Asks the local recognizer first and the remote one only for what it does not know.
    Every audit_every-th local answer is checked with the remote one too, which wins if
    they disagree; 0 turns the audit off. on_disagreement hears the local answer found
    wrong, so its source can be dropped."""

    def __init__(
        self,
        local: Recognizer,
        remote: Recognizer,
        audit_every: int = 0,
        on_disagreement: Callable[[Match], None] = lambda _: None,
    ) -> None:
        self._local = local
        self._remote = remote
        self._audit_every = audit_every
        self._on_disagreement = on_disagreement
        self._local_answers = 0
        self.name = remote.name

    async def recognize(self, audio: bytes, /) -> Match | None:
        local = await self._local.recognize(audio)
        if local is None:
            return self._tag(await self._remote.recognize(audio))
        self._local_answers += 1
        if not self._audit_every or self._local_answers % self._audit_every:
            return local
        try:
            remote = await self._remote.recognize(audio)
        except RecognitionError:
            LOG.warning("index_audit_skipped", extra={"index": local.track.key}, exc_info=True)
            return local
        return self._audit(local, remote)

    def _audit(self, local: Match, remote: Match | None) -> Match:
        if remote is None or remote.track.key == local.track.key:
            return local.model_copy(update={"recognized_by": AUDITED if remote else INDEX})
        LOG.warning(
            "index_audit_disagreed",
            extra={
                "index": local.track.key,
                "remote": remote.track.key,
                "origin": local.index_origin,
            },
        )
        self._on_disagreement(local)
        return remote.model_copy(update={"recognized_by": self._remote.name})

    def _tag(self, match: Match | None) -> Match | None:
        return match.model_copy(update={"recognized_by": self._remote.name}) if match else None
