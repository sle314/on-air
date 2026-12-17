import logging
from collections.abc import Awaitable, Callable
from typing import Protocol

import aiohttp
import stamina
from shazamio.exceptions import BadContentType, BadResponseStatus, FailedDecodeJson, RateLimited
from shazamio_core import SignatureError

from audio_scraper.domain.models import Match
from audio_scraper.recognition.base import RecognitionError
from audio_scraper.recognition.shazam_answer import Answer, UnexpectedAnswerError, parse_answer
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


@stamina.retry(on=TRANSIENT_ERRORS, attempts=6, timeout=None, wait_initial=5.0, wait_max=120.0)
async def ask_shazam(throttle: Throttle, call: Callable[[], Awaitable[Answer]]) -> Answer:
    try:
        return await throttle.paced(call, refused=lambda error: isinstance(error, RateLimited))
    except RateLimited:
        LOG.warning("shazam_rate_limited", extra={"interval_s": throttle.interval_s})
        raise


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
