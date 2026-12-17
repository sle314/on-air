import logging
from datetime import datetime
from urllib.parse import quote, unquote, urlparse

from pydantic import ValidationError

from audio_scraper.domain.models import Episode, ReferenceTrack
from audio_scraper.sources.mixcloud.client import Json

LOG = logging.getLogger(__name__)

SOURCE_NAME = "mixcloud"
HOSTS = frozenset({"mixcloud.com", "www.mixcloud.com", "m.mixcloud.com"})


def key_from_url(url: str) -> str:
    return quote(f"/{unquote(urlparse(url).path).strip('/')}/")


def to_episode(cloudcast: Json) -> Episode:
    return Episode(
        source=SOURCE_NAME,
        external_id=cloudcast["key"],
        url=cloudcast["url"],
        title=cloudcast["name"],
        published_at=datetime.fromisoformat(cloudcast["created_time"]),
        duration_s=cloudcast["audio_length"],
        tags=tuple(tag["name"] for tag in cloudcast.get("tags", [])),
        image_url=_image(cloudcast),
    )


def _image(cloudcast: Json) -> str | None:
    pictures = cloudcast.get("pictures") or {}
    return pictures.get("1024wx1024h") or pictures.get("extra_large")


def to_reference_tracks(sections: list[Json]) -> list[ReferenceTrack]:
    tracks = []
    for section in sections:
        if section.get("__typename") != "TrackSection":
            continue
        try:
            tracks.append(
                ReferenceTrack.model_validate(
                    {
                        "artist": section.get("artistName"),
                        "title": section.get("songName"),
                        "start_s": section.get("startSeconds"),
                    }
                )
            )
        except ValidationError:
            LOG.warning(
                "mixcloud_section_skipped",
                extra={
                    "artist": section.get("artistName"),
                    "title": section.get("songName"),
                    "start_s": section.get("startSeconds"),
                },
            )
    return tracks
