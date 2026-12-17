from typing import Protocol

from audio_scraper.domain.models import Track
from audio_scraper.recognition.shazam import FAILURES, ask_shazam
from audio_scraper.recognition.shazam_answer import SHAZAM_KEY, Answer, parse_track
from audio_scraper.throttle import Throttle


class ShazamTrackClient(Protocol):
    async def track_about(self, track_id: int) -> Answer: ...


class TrackDetailsError(RuntimeError):
    """Shazam could not give a song's details this time; asking again later may."""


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
            raise TrackDetailsError(key) from error
