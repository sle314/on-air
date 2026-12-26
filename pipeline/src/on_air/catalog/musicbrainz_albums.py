"""A band's studio albums and their songs, picked from MusicBrainz's answers."""

from collections import Counter

from pydantic import Field

from on_air.answers import Lenient, Record
from on_air.domain.albums import Album

_KINDS = frozenset(["Album", "EP"])
# Media that hold no songs of the album as released: a bonus film.
_FILM = frozenset(["DVD-Video", "Blu-ray", "VHS", "VCD", "SVCD", "HD-DVD"])


class ReleaseGroup(Lenient):
    id: str
    title: str
    primary_type: str | None = Field(default=None, alias="primary-type")
    secondary_types: list[str] = Field(default_factory=list, alias="secondary-types")
    first_release_date: str = Field(default="", alias="first-release-date")

    @property
    def is_studio_album(self) -> bool:
        """An album or EP with no second type: not live, a compilation, a soundtrack or a
        remix."""
        return self.primary_type in _KINDS and not self.secondary_types


class RecordingRef(Lenient):
    title: str


class Track(Lenient):
    title: str
    recording: RecordingRef | None = None

    @property
    def song(self) -> str:
        """The song's own title: a release may print it censored or abridged."""
        return self.recording.title if self.recording else self.title


class Medium(Lenient):
    format: str | None = None
    tracks: list[Track] = Field(default_factory=list)


class Release(Lenient):
    id: str
    date: str = ""
    media: list[Medium] = Field(default_factory=list)

    @property
    def songs(self) -> tuple[str, ...]:
        return tuple(
            track.song
            for medium in self.media
            if medium.format not in _FILM
            for track in medium.tracks
        )


def studio_albums(groups: list[Record]) -> list[ReleaseGroup]:
    """Oldest first; one never released yet, with no date, last."""
    found = [ReleaseGroup.model_validate(raw) for raw in groups]
    return sorted(
        (group for group in found if group.is_studio_album),
        key=lambda group: (group.first_release_date or "9999", group.title),
    )


def album_of(group: ReleaseGroup, releases: list[Record]) -> Album | None:
    """The album as most of its releases list it, so a deluxe edition's extra songs don't
    count, even one out the same day: the earliest release with the song count most releases
    share, the smaller count on a tie. None when no release lists any song."""
    listed = [r for r in map(Release.model_validate, releases) if r.songs]
    if not listed:
        return None
    counts = Counter(len(r.songs) for r in listed)
    usual = min(counts, key=lambda count: (-counts[count], count))
    first = min(
        (r for r in listed if len(r.songs) == usual), key=lambda r: (r.date or "9999", r.id)
    )
    return Album(
        id=group.id,
        title=group.title,
        kind="ep" if group.primary_type == "EP" else "album",
        released=group.first_release_date or None,
        songs=first.songs,
    )
