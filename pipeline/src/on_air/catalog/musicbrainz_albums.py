"""A band's studio albums and their songs, picked from MusicBrainz's answers."""

from pydantic import Field

from on_air.answers import Lenient, Record
from on_air.domain.albums import Album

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
        """An album with no second type: not live, a compilation, a soundtrack or a remix."""
        return self.primary_type == "Album" and not self.secondary_types


class Track(Lenient):
    title: str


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
            track.title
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
    """The album as first released: the songs of its earliest release, so a later deluxe
    edition's extra songs don't count; among releases of one day, the one with most songs.
    None when no release lists any song."""
    listed = [r for r in map(Release.model_validate, releases) if r.songs]
    if not listed:
        return None
    first = min(listed, key=lambda r: (r.date or "9999", -len(r.songs), r.id))
    return Album(
        id=group.id,
        title=group.title,
        released=group.first_release_date or None,
        songs=first.songs,
    )
