from typing import Protocol

from audio_scraper.domain.models import Match


class RecognitionError(RuntimeError):
    pass


class RecognizerUnavailableError(RuntimeError):
    pass


class Recognizer(Protocol):
    name: str

    async def recognize(self, audio: bytes, /) -> Match | None: ...
