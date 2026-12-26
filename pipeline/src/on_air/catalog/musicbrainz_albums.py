"""A band's studio albums and their songs, picked from MusicBrainz's answers."""

import re
from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass

from pydantic import Field

from on_air.answers import Lenient, Record
from on_air.catalog.album_matching import played_keys
from on_air.catalog.credits import search_title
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
    id: str = ""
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
    def is_live(self) -> bool:
        return self.recording is not None and self.recording.disambiguation.startswith("live")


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


_ARTICLE = re.compile(r"^(?:a|an|the) ")
# How MusicBrainz names a track that is no song, as a hidden track's silence.
_NO_SONG = frozenset(["untitled", "silence", "unknown"])


def _song_keys(title: str) -> set[str]:
    """Each song the title names, without a leading article, which editions add or drop
    ("Song for the Dead")."""
    return {_ARTICLE.sub("", key) for key in played_keys(title)}


@dataclass(frozen=True)
class Picked:
    """An album's songs as most of its releases list them, then the songs only some add, each
    known also by the recordings it goes by."""

    group: ReleaseGroup
    main: tuple[str, ...]
    extra: tuple[str, ...]
    recordings: dict[str, set[str]]
    live: frozenset[str]

    def keys(self, songs: Iterable[str]) -> set[str]:
        return set().union(*map(_song_keys, songs))

    def heard_as(self, songs: Iterable[str]) -> set[str]:
        wanted = self.keys(songs)
        return {rec for rec, keys in self.recordings.items() if keys & wanted}


def picked_from(group: ReleaseGroup, releases: list[Record]) -> Picked | None:
    """The tracklist the most releases share in length, each track by the title most of them
    give it, the smaller length on a tie; then, from every release oldest first, each song
    none of it has, a remix or live take of a song counting as that song, as do a medley of
    its songs and another title of one of its recordings ("Millionaire"). None when no
    release lists any song."""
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
    known = set().union(*map(_song_keys, main))
    tracks = [track for release in listed for track in release.tracks]
    recordings: dict[str, set[str]] = {}
    for track in tracks:
        if track.recording and _song_keys(track.song) <= known:
            recordings.setdefault(track.recording.id, _song_keys(track.song))
    extra: list[str] = []
    live: set[str] = set()
    for track in tracks:
        recording = track.recording.id if track.recording else ""
        keys = _song_keys(track.song)
        if recording in recordings or keys <= known | _NO_SONG:
            continue
        recordings[recording] = keys
        known |= keys
        extra.append(search_title(track.song))
        if track.is_live:
            live.add(extra[-1])
    return Picked(group, main, tuple(extra), recordings, frozenset(live))


def _ends_one_of(song: str, keys: set[str]) -> bool:
    """Whether the song's title is how one of those songs' titles ends, as a live take of
    "…but I Feel Like a Millionaire" is often called "Millionaire"."""
    return any(key.endswith(f" {own}") for own in _song_keys(song) for key in keys)


def band_albums(picked: list[Picked]) -> list[Album]:
    """Each album with the songs only some of its releases add, but none another album or EP
    has as its own (a live disc of old songs), by title, recording or the short title a live
    take goes by, nor an earlier one's
    extras; an EP whose songs are all on a studio album or an earlier EP, as a reissue, is
    left out."""
    mains = [album.keys(album.main) for album in picked]
    main_recordings = [album.heard_as(album.main) for album in picked]
    extras: list[tuple[str, ...]] = []
    taken: set[str] = set()
    for index, album in enumerate(picked):
        others = taken.union(*mains[:index], *mains[index + 1 :])
        elsewhere = set().union(*main_recordings[:index], *main_recordings[index + 1 :])
        extras.append(
            tuple(
                song
                for song in album.extra
                if not _song_keys(song) & others
                and not album.heard_as([song]) & elsewhere
                and not (song in album.live and _ends_one_of(song, others))
            )
        )
        taken |= album.keys(extras[-1])
    keys = [
        main | album.keys(extra) for main, extra, album in zip(mains, extras, picked, strict=True)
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
