import base64
import hashlib
import hmac
import json
import logging
import time
from pathlib import Path

import httpx
from pydantic import BaseModel, ConfigDict, Field, SecretStr

from audio_scraper.domain.models import Match, Track
from audio_scraper.recognition.base import RecognitionError, RecognizerUnavailableError
from audio_scraper.storage import JsonStore
from audio_scraper.throttle import Throttle

LOG = logging.getLogger(__name__)

ACRCLOUD_KEY = "acrcloud:"
IDENTIFY_PATH = "/v1/identify"
NO_RESULT = 1001
NO_FINGERPRINT = 2004
LIMIT_EXCEEDED = 3003
TOO_MANY_REQUESTS = 3015


class Credentials(BaseModel):
    """A project's host, access key and secret, from ACRCloud's console."""

    host: str
    access_key: SecretStr
    secret: SecretStr


class BudgetSpentError(RecognizerUnavailableError):
    def __init__(self, limit: int) -> None:
        super().__init__(f"acrcloud: all {limit} requests allowed have been sent")


class RequestBudget:
    """How many requests may still be sent, counted on disk across runs, so a capped trial is
    never overdrawn however often the pipeline runs."""

    def __init__(self, path: Path, limit: int) -> None:
        self._path = path
        self.limit = limit

    @property
    def used(self) -> int:
        try:
            return int(json.loads(self._path.read_text())["used"])
        except FileNotFoundError:
            return 0

    def spend(self) -> None:
        used = self.used
        if used >= self.limit:
            raise BudgetSpentError(self.limit)
        JsonStore(self._path.parent).write_text(self._path.name, json.dumps({"used": used + 1}))


class _Parsed(BaseModel):
    model_config = ConfigDict(extra="ignore", populate_by_name=True)


class _Named(_Parsed):
    name: str


class _ExternalIds(_Parsed):
    isrc: str | list[str] | None = None


class _Music(_Parsed):
    acrid: str
    title: str
    artists: list[_Named] = Field(default_factory=list)
    album: _Named | None = None
    label: str | None = None
    release_date: str | None = None
    genres: list[_Named] = Field(default_factory=list)
    external_ids: _ExternalIds = Field(default_factory=_ExternalIds)
    play_offset_ms: float | None = None


class _Status(_Parsed):
    code: int
    msg: str = ""


class _Metadata(_Parsed):
    music: list[_Music] = Field(default_factory=list)


class _Answer(_Parsed):
    status: _Status
    metadata: _Metadata = Field(default_factory=_Metadata)


class ACRCloudRecognizer:
    """ACRCloud's clip-by-clip recognition, against its music catalogue."""

    name = "acrcloud"

    def __init__(
        self,
        http: httpx.AsyncClient,
        credentials: Credentials,
        throttle: Throttle,
        budget: RequestBudget,
    ) -> None:
        self._http = http
        self._credentials = credentials
        self._throttle = throttle
        self._budget = budget

    async def recognize(self, audio: bytes, /) -> Match | None:
        self._budget.spend()
        await self._throttle.wait()
        try:
            response = await self._http.post(
                f"https://{self._credentials.host}{IDENTIFY_PATH}",
                data=self._signed_fields(len(audio)),
                files={"sample": ("clip.flac", audio, "audio/flac")},
            )
            response.raise_for_status()
            answer = _Answer.model_validate(response.json())
        except (httpx.HTTPError, ValueError) as error:
            raise RecognitionError(self.name) from error
        return self._match(answer)

    def _match(self, answer: _Answer) -> Match | None:
        code = answer.status.code
        if code in {NO_RESULT, NO_FINGERPRINT}:
            self._throttle.recover()
            return None
        if code == LIMIT_EXCEEDED:
            LOG.warning("acrcloud_limit_exceeded", extra={"reason": answer.status.msg})
            raise RecognizerUnavailableError(self.name)
        if code == TOO_MANY_REQUESTS:
            self._throttle.slow_down()
            LOG.warning("acrcloud_rate_limited", extra={"interval_s": self._throttle.interval_s})
            raise RecognitionError(self.name)
        if code != 0 or not answer.metadata.music:
            LOG.warning("acrcloud_refused", extra={"code": code, "reason": answer.status.msg})
            raise RecognitionError(self.name)
        self._throttle.recover()
        best = answer.metadata.music[0]
        offset = best.play_offset_ms / 1000 if best.play_offset_ms is not None else None
        return Match(track=_track(best), skew=0, song_offset_s=offset, recognized_by=self.name)

    def _signed_fields(self, size: int) -> dict[str, str]:
        timestamp = str(int(time.time()))
        access_key = self._credentials.access_key.get_secret_value()
        signed = f"POST\n{IDENTIFY_PATH}\n{access_key}\naudio\n1\n{timestamp}"
        digest = hmac.new(
            self._credentials.secret.get_secret_value().encode(), signed.encode(), hashlib.sha1
        ).digest()
        return {
            "access_key": access_key,
            "sample_bytes": str(size),
            "timestamp": timestamp,
            "signature": base64.b64encode(digest).decode(),
            "data_type": "audio",
            "signature_version": "1",
        }


def _track(music: _Music) -> Track:
    isrc = music.external_ids.isrc
    return Track(
        key=f"{ACRCLOUD_KEY}{music.acrid}",
        title=music.title,
        artist=" & ".join(artist.name for artist in music.artists) or "Unknown",
        isrc=_first(isrc),
        album=music.album.name if music.album else None,
        label=music.label,
        released=music.release_date,
        genre=music.genres[0].name if music.genres else None,
    )


def _first(isrc: str | list[str] | None) -> str | None:
    """ACRCloud gives one ISRC, or a list when the song has several."""
    if isinstance(isrc, list):
        return isrc[0] if isrc else None
    return isrc
