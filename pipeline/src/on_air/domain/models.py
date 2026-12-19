from datetime import date, datetime
from enum import StrEnum

from pydantic import BaseModel, ConfigDict


class Model(BaseModel):
    model_config = ConfigDict(frozen=True)


class Episode(Model):
    source: str
    external_id: str
    url: str
    title: str
    published_at: datetime
    duration_s: int
    aired_on: date | None = None
    tags: tuple[str, ...] = ()
    image_url: str | None = None


class Track(Model):
    key: str
    title: str
    artist: str
    isrc: str | None = None
    album: str | None = None
    label: str | None = None
    released: str | None = None
    url: str | None = None
    genre: str | None = None
    cover_url: str | None = None
    preview_url: str | None = None
    apple_track_id: str | None = None
    apple_album_id: str | None = None
    apple_artist_id: str | None = None


class Match(Model):
    """song_offset_s is where in the song the clip matched, so its start can be estimated;
    index_origin names the indexed recording that matched, when our own index answered."""

    track: Track
    skew: float
    song_offset_s: float | None = None
    recognized_by: str | None = None
    index_origin: str | None = None


class ClipStatus(StrEnum):
    RECOGNIZED = "recognized"
    INFERRED = "inferred"
    FAILED = "failed"


class ClipResult(Model):
    """An inferred clip was skipped inside a song and given that song's match."""

    offset_s: float
    length_s: float
    match: Match | None = None
    status: ClipStatus = ClipStatus.RECOGNIZED

    @property
    def failed(self) -> bool:
        return self.status is ClipStatus.FAILED

    @property
    def track(self) -> Track | None:
        return self.match.track if self.match else None

    @property
    def end_s(self) -> float:
        return self.offset_s + self.length_s


class TrackPlay(Model):
    track: Track
    start_s: float
    end_s: float
    hits: int

    def covers(self, offset_s: float) -> bool:
        return self.start_s <= offset_s < self.end_s


class ReferenceTrack(Model):
    artist: str
    title: str
    start_s: int | None = None
