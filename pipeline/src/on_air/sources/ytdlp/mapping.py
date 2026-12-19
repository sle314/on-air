import re
from collections.abc import Callable, Mapping
from datetime import UTC, datetime

from pydantic import JsonValue

from on_air.domain.models import Episode, ReferenceTrack

type Info = Mapping[str, JsonValue]
type FirstSeen = Callable[[Episode], datetime | None]

# Chapter titles like "01. Artist - Title": an optional number, then a dash between the two.
_CHAPTER = re.compile(r"^\s*(?:\d+[.)]\s*)?(?P<artist>.+?)\s+[-\u2013\u2014]\s+(?P<title>.+)$")


TIMESTAMPS = ("timestamp", "release_timestamp")
DATES = ("upload_date", "release_date")


class MalformedInfoError(ValueError):
    """yt-dlp's answer lacks a field an episode cannot do without."""


def text(info: Info, field: str) -> str | None:
    """A non-empty text field; ids some sites give as numbers count as text."""
    value = info.get(field)
    if isinstance(value, bool) or not isinstance(value, str | int):
        return None
    return str(value) or None


def number(info: Info, field: str) -> float | None:
    value = info.get(field)
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    return value


def infos(info: Info, field: str) -> list[Info]:
    """The objects listed in a field; yt-dlp leaves None in place of entries it couldn't read."""
    value = info.get(field)
    if not isinstance(value, list):
        return []
    return [item for item in value if isinstance(item, dict)]


def is_dated(info: Info) -> bool:
    return any(info.get(field) for field in (*TIMESTAMPS, *DATES))


def to_episode(info: Info, first_seen: FirstSeen | None = None) -> Episode:
    """first_seen gives the date an undated episode was saved with before, if it was."""
    external_id = _required(info, "id")
    published = _published(info)
    tags = info.get("tags")
    episode = Episode(
        source=(text(info, "extractor_key") or text(info, "ie_key") or "ytdlp").lower(),
        external_id=external_id,
        url=text(info, "webpage_url") or _required(info, "url"),
        title=text(info, "title") or external_id,
        published_at=published or datetime.now(UTC),
        duration_s=round(number(info, "duration") or 0),
        tags=tuple(tag for tag in tags if isinstance(tag, str)) if isinstance(tags, list) else (),
        image_url=text(info, "thumbnail"),
    )
    if published is None and first_seen and (seen := first_seen(episode)):
        return episode.model_copy(update={"published_at": seen})
    return episode


def to_reference_tracks(info: Info) -> list[ReferenceTrack]:
    """Chapters named "Artist - Title", as many DJ sets on YouTube have them."""
    tracks = []
    for chapter in infos(info, "chapters"):
        if found := _CHAPTER.match(text(chapter, "title") or ""):
            start = number(chapter, "start_time")
            start_s = None if start is None else round(start)
            tracks.append(ReferenceTrack(**found.groupdict(), start_s=start_s))
    return tracks


def _required(info: Info, field: str) -> str:
    if (value := text(info, field)) is None:
        msg = f"yt-dlp info has no {field}"
        raise MalformedInfoError(msg)
    return value


def _published(info: Info) -> datetime | None:
    """None when the site gives no date at all."""
    if timestamp := next(filter(None, (number(info, f) for f in TIMESTAMPS)), None):
        try:
            return datetime.fromtimestamp(timestamp, UTC)
        except (OverflowError, OSError) as error:
            msg = f"yt-dlp info has an impossible timestamp {timestamp}"
            raise MalformedInfoError(msg) from error
    if day := next(filter(None, (text(info, f) for f in DATES)), None):
        return datetime.strptime(day, "%Y%m%d").replace(tzinfo=UTC)
    return None
