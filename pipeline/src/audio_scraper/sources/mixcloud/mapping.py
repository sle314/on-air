import logging
from datetime import datetime
from urllib.parse import quote, unquote, urlparse

from pydantic import Field, ValidationError

from audio_scraper.answers import Lenient, Record
from audio_scraper.domain.models import Episode, ReferenceTrack

LOG = logging.getLogger(__name__)

SOURCE_NAME = "mixcloud"
HOSTS = frozenset({"mixcloud.com", "www.mixcloud.com", "m.mixcloud.com"})


class _Tag(Lenient):
    name: str


class _Pictures(Lenient):
    square_1024: str | None = Field(None, alias="1024wx1024h")
    extra_large: str | None = None


class _Cloudcast(Lenient):
    key: str
    url: str
    name: str
    created_time: str
    audio_length: int
    tags: list[_Tag] = Field(default_factory=list)
    pictures: _Pictures | None = None


def key_from_url(url: str) -> str:
    return quote(f"/{unquote(urlparse(url).path).strip('/')}/")


def to_episode(raw: Record) -> Episode:
    cloudcast = _Cloudcast.model_validate(raw)
    pictures = cloudcast.pictures or _Pictures()
    return Episode(
        source=SOURCE_NAME,
        external_id=cloudcast.key,
        url=cloudcast.url,
        title=cloudcast.name,
        published_at=datetime.fromisoformat(cloudcast.created_time),
        duration_s=cloudcast.audio_length,
        tags=tuple(tag.name for tag in cloudcast.tags),
        image_url=pictures.square_1024 or pictures.extra_large,
    )


def to_reference_tracks(sections: list[Record]) -> list[ReferenceTrack]:
    tracks = []
    for section in sections:
        if section.get("__typename") != "TrackSection":
            continue
        fields = {
            "artist": section.get("artistName"),
            "title": section.get("songName"),
            "start_s": section.get("startSeconds"),
        }
        try:
            tracks.append(ReferenceTrack.model_validate(fields))
        except ValidationError:
            LOG.warning("mixcloud_section_skipped", extra=fields)
    return tracks
