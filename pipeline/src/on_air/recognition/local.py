import logging
from collections.abc import Callable

from on_air.audio.ffmpeg import FFmpegError, decode_samples
from on_air.catalog.credits import same_song
from on_air.domain.models import Match
from on_air.fingerprint.index import FingerprintIndex
from on_air.recognition.base import RecognitionError, Recognizer

LOG = logging.getLogger(__name__)

INDEX = "index"
AUDITED = "index,audited"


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
    they disagree; 0 turns the audit off. on_disagreement hears the local answer found to be
    another song, so its source can be dropped."""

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
        # The remote answer wins either way; only another song proves the fingerprint wrong.
        wrong = not same_song(local.track, remote.track)
        LOG.warning(
            "index_audit_disagreed",
            extra={
                "index": local.track.key,
                "remote": remote.track.key,
                "origin": local.index_origin,
                "same_song": not wrong,
            },
        )
        if wrong:
            self._on_disagreement(local)
        return remote.model_copy(update={"recognized_by": self._remote.name})

    def _tag(self, match: Match | None) -> Match | None:
        return match.model_copy(update={"recognized_by": self._remote.name}) if match else None
