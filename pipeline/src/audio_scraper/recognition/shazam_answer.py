from pydantic import Field, JsonValue, ValidationError

from audio_scraper.answers import Lenient
from audio_scraper.domain.models import Match, Track

type Answer = JsonValue

SHAZAM_KEY = "shazam:"


class UnexpectedAnswerError(RuntimeError):
    pass


class _Best(Lenient):
    offset: float | None = None
    timeskew: float | None = None
    frequencyskew: float | None = None


class _MetadataItem(Lenient):
    title: str
    text: str


class _Section(Lenient):
    metadata: list[_MetadataItem] = Field(default_factory=list)


class _Action(Lenient):
    type: str | None = None
    id: str | None = None
    uri: str | None = None


class _Hub(Lenient):
    actions: list[_Action] | None = None


class _Images(Lenient):
    coverart: str | None = None
    coverarthq: str | None = None


class _Genres(Lenient):
    primary: str | None = None


class _Artist(Lenient):
    adamid: str | None = None


class _Track(Lenient):
    key: str | int
    title: str
    subtitle: str = ""
    isrc: str | None = None
    url: str | None = None
    genres: _Genres | None = None
    images: _Images | None = None
    hub: _Hub | None = None
    artists: list[_Artist] | None = None
    sections: list[_Section] = Field(default_factory=list)
    albumadamid: str | None = None


def parse_answer(answer: Answer) -> Match | None:
    # shazamio also returns error bodies, which must not be cached as "no match".
    if not isinstance(answer, dict) or "matches" not in answer:
        raise UnexpectedAnswerError(answer)
    track, matches = answer.get("track"), answer.get("matches")
    if not matches:
        return None
    if not isinstance(matches, list) or not track:
        raise UnexpectedAnswerError(answer)
    try:
        return _to_match(_Track.model_validate(track), _Best.model_validate(matches[0]))
    except ValidationError as error:
        raise UnexpectedAnswerError(answer) from error


def parse_track(answer: Answer) -> Track:
    try:
        return _to_track(_Track.model_validate(answer))
    except ValidationError as error:
        raise UnexpectedAnswerError(answer) from error


def _to_match(track: _Track, best: _Best) -> Match:
    skew = max(abs(best.timeskew or 0.0), abs(best.frequencyskew or 0.0))
    return Match(track=_to_track(track), skew=skew, song_offset_s=best.offset)


def _to_track(track: _Track) -> Track:
    metadata = {item.title: item.text for section in track.sections for item in section.metadata}
    images, actions = track.images or _Images(), _hub_actions(track)
    artists = track.artists or [_Artist()]
    uri, apple_music = actions.get("uri"), actions.get("applemusicplay")
    return Track(
        key=f"{SHAZAM_KEY}{track.key}",
        title=track.title,
        artist=track.subtitle,
        isrc=track.isrc,
        album=metadata.get("Album"),
        label=metadata.get("Label"),
        released=metadata.get("Released"),
        url=track.url,
        genre=track.genres.primary if track.genres else None,
        cover_url=images.coverarthq or images.coverart,
        preview_url=uri.uri if uri else None,
        apple_track_id=apple_music.id if apple_music else None,
        apple_album_id=track.albumadamid,
        apple_artist_id=artists[0].adamid,
    )


def _hub_actions(track: _Track) -> dict[str, _Action]:
    """The first action of each type."""
    actions = (track.hub.actions if track.hub else None) or []
    return {action.type: action for action in reversed(actions) if action.type is not None}
