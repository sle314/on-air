from collections.abc import Mapping
from typing import Any

from pydantic import ValidationError

from audio_scraper.domain.models import Match, Track

type Answer = Mapping[str, Any]

SHAZAM_KEY = "shazam:"
_MALFORMED = (KeyError, IndexError, TypeError, AttributeError, ValidationError)


class UnexpectedAnswerError(RuntimeError):
    pass


def parse_answer(answer: Answer) -> Match | None:
    # shazamio also returns error bodies, which must not be cached as "no match".
    if not isinstance(answer, Mapping) or "matches" not in answer:
        raise UnexpectedAnswerError(answer)
    track, matches = answer.get("track"), answer.get("matches")
    if not track or not matches:
        return None
    try:
        return _to_match(track, matches[0])
    except _MALFORMED as error:
        raise UnexpectedAnswerError(answer) from error


def parse_track(answer: Answer) -> Track:
    try:
        return _to_track(answer)
    except _MALFORMED as error:
        raise UnexpectedAnswerError(answer) from error


def _to_match(track: Answer, best: Answer) -> Match:
    skew = max(abs(best.get("timeskew") or 0.0), abs(best.get("frequencyskew") or 0.0))
    return Match(track=_to_track(track), skew=skew, song_offset_s=best.get("offset"))


def _to_track(track: Answer) -> Track:
    metadata = _metadata(track)
    images, actions = track.get("images") or {}, _hub_actions(track)
    artists = track.get("artists") or [{}]
    return Track(
        key=f"{SHAZAM_KEY}{track['key']}",
        title=track["title"],
        artist=track.get("subtitle", ""),
        isrc=track.get("isrc"),
        album=metadata.get("Album"),
        label=metadata.get("Label"),
        released=metadata.get("Released"),
        url=track.get("url"),
        genre=(track.get("genres") or {}).get("primary"),
        cover_url=images.get("coverarthq") or images.get("coverart"),
        preview_url=actions.get("uri", {}).get("uri"),
        apple_track_id=actions.get("applemusicplay", {}).get("id"),
        apple_album_id=track.get("albumadamid"),
        apple_artist_id=artists[0].get("adamid"),
    )


def _metadata(track: Answer) -> dict[str, str]:
    sections = track.get("sections", [])
    return {item["title"]: item["text"] for s in sections for item in s.get("metadata", [])}


def _hub_actions(track: Answer) -> dict[str, Answer]:
    actions = (track.get("hub") or {}).get("actions") or []
    return {action["type"]: action for action in reversed(actions) if "type" in action}
