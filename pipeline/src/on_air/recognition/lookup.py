import logging
from collections.abc import Mapping
from pathlib import Path

from on_air.audio.ffmpeg import FFmpegError, extract_clip
from on_air.domain.models import ClipResult, ClipStatus
from on_air.recognition.base import (
    RecognitionError,
    Recognizer,
    RecognizerUnavailableError,
)

LOG = logging.getLogger(__name__)

MAX_FAILURES_IN_A_ROW = 3


class ClipLookup:
    """Gives a clip's known result, or extracts the clip and asks the recognizer. Stops once
    the recognizer fails several clips in a row: it is down or blocking us, and every further
    clip would only burn its retries."""

    def __init__(
        self, audio: Path, clip_s: float, recognizer: Recognizer, known: Mapping[float, ClipResult]
    ) -> None:
        self._audio = audio
        self._clip_s = clip_s
        self._recognizer = recognizer
        self._known = known
        self._failures_in_a_row = 0
        self.undecodable = 0

    async def __call__(self, offset_s: float) -> ClipResult:
        # A known result says nothing of the recognizer now, so it doesn't break a run of
        # failures: a rerun past an outage's scattered failures still stops.
        if known := self._known.get(offset_s):
            return known
        try:
            clip = await extract_clip(self._audio, offset_s, self._clip_s)
        except FFmpegError:
            # Failed, not no match: a damaged file can be downloaded again, and a cached no match
            # would outlive it. Not the recognizer's failure, so no run of failures grows.
            LOG.warning("clip_undecodable", extra={"offset_s": offset_s}, exc_info=True)
            self.undecodable += 1
            return ClipResult(offset_s=offset_s, length_s=self._clip_s, status=ClipStatus.FAILED)
        result = await self._recognize(clip, offset_s)
        self._failures_in_a_row = self._failures_in_a_row + 1 if result.failed else 0
        if self._failures_in_a_row >= MAX_FAILURES_IN_A_ROW:
            raise RecognizerUnavailableError(self._recognizer.name)
        return result

    async def _recognize(self, clip: bytes, offset_s: float) -> ClipResult:
        try:
            match = await self._recognizer.recognize(clip)
        except RecognitionError:
            LOG.warning("clip_recognition_failed", extra={"offset_s": offset_s}, exc_info=True)
            return ClipResult(offset_s=offset_s, length_s=self._clip_s, status=ClipStatus.FAILED)
        return ClipResult(offset_s=offset_s, length_s=self._clip_s, match=match)
