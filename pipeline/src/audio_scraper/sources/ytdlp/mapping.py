import re
from collections.abc import Mapping
from datetime import UTC, datetime
from typing import Any

from audio_scraper.domain.models import Episode, ReferenceTrack

type Info = Mapping[str, Any]

# Chapter titles like "01. Artist - Title": an optional number, then a dash between the two.
_CHAPTER = re.compile("^\\s*(?:\\d+[.)]\\s*)?(?P<artist>.+?)\\s+[-\u2013\u2014]\\s+(?P<title>.+)$")


TIMESTAMPS = ("timestamp", "release_timestamp")
DATES = ("upload_date", "release_date")


def is_dated(info: Info) -> bool:
    return any(info.get(field) for field in (*TIMESTAMPS, *DATES))


def to_episode(info: Info) -> Episode:
    key = info.get("extractor_key") or info.get("ie_key") or "ytdlp"
    return Episode(
        source=str(key).lower(),
        external_id=str(info["id"]),
        url=info.get("webpage_url") or info["url"],
        title=info.get("title") or str(info["id"]),
        published_at=_published(info),
        duration_s=round(info.get("duration") or 0),
        tags=tuple(info.get("tags") or ()),
        image_url=info.get("thumbnail"),
    )


def to_reference_tracks(info: Info) -> list[ReferenceTrack]:
    """Chapters named "Artist - Title", as many DJ sets on YouTube have them."""
    tracks = []
    for chapter in info.get("chapters") or ():
        if found := _CHAPTER.match(chapter.get("title") or ""):
            start = chapter.get("start_time")
            start_s = None if start is None else round(start)
            tracks.append(ReferenceTrack(**found.groupdict(), start_s=start_s))
    return tracks


def _published(info: Info) -> datetime:
    """Some sites give no date at all; then the time it was first seen stands in."""
    if timestamp := next((info[f] for f in TIMESTAMPS if info.get(f)), None):
        return datetime.fromtimestamp(timestamp, UTC)
    if day := next((info[f] for f in DATES if info.get(f)), None):
        return datetime.strptime(day, "%Y%m%d").replace(tzinfo=UTC)
    return datetime.now(UTC)
