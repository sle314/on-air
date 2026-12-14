import logging
from collections.abc import Awaitable, Callable
from typing import Protocol

import aiohttp
import stamina
from shazamio.exceptions import BadContentType, BadResponseStatus, FailedDecodeJson, RateLimited
from shazamio_core import SignatureError

from audio_scraper.domain.models import Match, Track
from audio_scraper.recognition.base import RecognitionError
from audio_scraper.recognition.shazam_answer import (
    SHAZAM_KEY,
    Answer,
    UnexpectedAnswerError,
    parse_answer,
    parse_track,
)
from audio_scraper.throttle import Throttle

LOG = logging.getLogger(__name__)

TRANSIENT_ERRORS = (
    BadContentType,
    BadResponseStatus,
    FailedDecodeJson,
    aiohttp.ClientError,
    TimeoutError,
)
FAILURES = (*TRANSIENT_ERRORS, UnexpectedAnswerError)


class ShazamClient(Protocol):
    async def recognize(self, data: bytes, /) -> Answer: ...


class ShazamTrackClient(Protocol):
    async def track_about(self, track_id: int) -> Answer: ...


@stamina.retry(on=TRANSIENT_ERRORS, attempts=6, timeout=None, wait_initial=5.0, wait_max=120.0)
async def ask_shazam(throttle: Throttle, call: Callable[[], Awaitable[Answer]]) -> Answer:
    await throttle.wait()
    try:
        answer = await call()
    except RateLimited:
        throttle.slow_down()
        LOG.warning("shazam_rate_limited", extra={"interval_s": throttle.interval_s})
        raise
    throttle.recover()
    return answer


class ShazamRecognizer:
    name = "shazam"

    def __init__(self, client: ShazamClient, throttle: Throttle) -> None:
        self._client = client
        self._throttle = throttle

    async def recognize(self, audio: bytes) -> Match | None:
        try:
            return parse_answer(
                await ask_shazam(self._throttle, lambda: self._client.recognize(audio))
            )
        except SignatureError:
            # A clip past the real end of the audio decodes to no samples at all.
            LOG.warning("shazam_clip_undecodable", extra={"bytes": len(audio)}, exc_info=True)
            return None
        except FAILURES as error:
            raise RecognitionError(self.name) from error


class ShazamDetails:
    """A song's full details by its Shazam key, for songs first saved without some."""

    def __init__(self, client: ShazamTrackClient, throttle: Throttle) -> None:
        self._client = client
        self._throttle = throttle

    async def track(self, key: str) -> Track | None:
        number = key.removeprefix(SHAZAM_KEY)
        if not key.startswith(SHAZAM_KEY) or not number.isdigit():
            return None
        try:
            answer = await ask_shazam(self._throttle, lambda: self._client.track_about(int(number)))
            return parse_track(answer)
        except FAILURES as error:
            raise RecognitionError(ShazamRecognizer.name) from error
