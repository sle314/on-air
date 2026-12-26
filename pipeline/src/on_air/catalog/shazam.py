from typing import Protocol

from on_air.domain.models import Track
from on_air.recognition.shazam import FAILURES, ask_shazam
from on_air.recognition.shazam_answer import (
    SHAZAM_KEY,
    Answer,
    UnexpectedAnswerError,
    parse_track,
)
from on_air.throttle import Throttle


class ShazamTrackClient(Protocol):
    async def track_about(self, track_id: int) -> Answer: ...


class TrackDetailsError(RuntimeError):
    """Shazam could not give a song's details this time; asking again later may."""


class UnreadableDetailsError(TrackDetailsError):
    """Shazam answered, but not with details that can be read."""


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
        except UnexpectedAnswerError as error:
            raise UnreadableDetailsError(key) from error
        except FAILURES as error:
            raise TrackDetailsError(key) from error
