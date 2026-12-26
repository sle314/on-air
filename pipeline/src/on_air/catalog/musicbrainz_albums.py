"""A band's studio albums and their songs, picked from MusicBrainz's answers."""

from collections import Counter
from dataclasses import dataclass

from pydantic import Field

from on_air.answers import Lenient, Record
from on_air.catalog.credits import names_a_version, plain_title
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
    disambiguation: str = ""


class Track(Lenient):
    title: str
    recording: RecordingRef | None = None

    @property
    def song(self) -> str:
        """The song's own title: a release may print it censored or abridged."""
        return self.recording.title if self.recording else self.title

    @property
    def is_version(self) -> bool:
        """A remix, edit or other take named in its title, or a recording noted as live."""
        live = self.recording is not None and "live" in self.recording.disambiguation.lower()
        return live or names_a_version(self.title) or names_a_version(self.song)


class Medium(Lenient):
    format: str | None = None
    tracks: list[Track] = Field(default_factory=list)


class Release(Lenient):
    id: str
    date: str = ""
    media: list[Medium] = Field(default_factory=list)

    @property
    def tracks(self) -> tuple[Track, ...]:
        return tuple(
            track for medium in self.media if medium.format not in _FILM for track in medium.tracks
        )


def studio_albums(groups: list[Record]) -> list[ReleaseGroup]:
    """Oldest first; one never released yet, with no date, last."""
    found = [ReleaseGroup.model_validate(raw) for raw in groups]
    return sorted(
        (group for group in found if group.is_studio_album),
        key=lambda group: (group.first_release_date or "9999", group.title),
    )


@dataclass(frozen=True)
class Picked:
    """An album's songs as most of its releases list them, then the songs only some add."""

    group: ReleaseGroup
    main: tuple[str, ...]
    extra: tuple[str, ...]


def picked_from(group: ReleaseGroup, releases: list[Record]) -> Picked | None:
    """The tracklist the most releases share in length, each track by the title most of them
    give it (so a clean edition's "Work Work" doesn't win over "Work Bitch"), the smaller
    length on a tie; then, from the other releases oldest first, each song none of it has,
    leaving out versions (a remix, a live take) of any song. None when no release lists any."""
    listed = sorted(
        (r for r in map(Release.model_validate, releases) if r.tracks),
        key=lambda r: (r.date or "9999", r.id),
    )
    if not listed:
        return None
    counts = Counter(len(r.tracks) for r in listed)
    usual = min(counts, key=lambda count: (-counts[count], count))
    alike = [r for r in listed if len(r.tracks) == usual]
    main = tuple(
        Counter(track.song for track in position).most_common(1)[0][0]
        for position in zip(*(r.tracks for r in alike), strict=True)
    )
    known = {plain_title(song) for song in main}
    extra: list[str] = []
    for release in listed:
        if len(release.tracks) == usual:
            continue
        for track in release.tracks:
            key = plain_title(track.song)
            if key in known or track.is_version:
                continue
            known.add(key)
            extra.append(track.song)
    return Picked(group, main, tuple(extra))


def band_albums(picked: list[Picked]) -> list[Album]:
    """Each album with the songs only some of its releases add, but none another album or EP
    has as its own (a live disc of old songs) nor an earlier one's extras; an EP whose songs
    are all on a studio album or an earlier EP, as a reissue, is left out."""
    mains = [{plain_title(song) for song in album.main} for album in picked]
    extras: list[tuple[str, ...]] = []
    taken: set[str] = set()
    for index, album in enumerate(picked):
        others = taken.union(*mains[:index], *mains[index + 1 :])
        extras.append(tuple(song for song in album.extra if plain_title(song) not in others))
        taken |= {plain_title(song) for song in extras[-1]}
    keys = [
        main | {plain_title(song) for song in extra}
        for main, extra in zip(mains, extras, strict=True)
    ]
    on_albums = set().union(
        *(own for own, album in zip(keys, picked, strict=True) if album.group.primary_type != "EP")
    )
    on_eps: set[str] = set()
    albums = []
    for album, extra, own in zip(picked, extras, keys, strict=True):
        if album.group.primary_type == "EP":
            if own <= on_albums | on_eps:
                continue
            on_eps |= own
        albums.append(
            Album(
                id=album.group.id,
                title=album.group.title,
                kind="ep" if album.group.primary_type == "EP" else "album",
                released=album.group.first_release_date or None,
                songs=(*album.main, *extra),
            )
        )
    return albums
