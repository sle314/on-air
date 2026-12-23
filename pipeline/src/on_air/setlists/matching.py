from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from enum import StrEnum

from on_air.catalog.credits import plain_title
from on_air.domain.text import artist_match_key, name_key


@dataclass(frozen=True, slots=True)
class RadioSong:
    """A recording that aired, under one of its titles."""

    recording: str
    artist: str
    title: str
    artist_key: str
    title_key: str
    plain: str
    artist_mbids: frozenset[str]
    plays: int

    @classmethod
    def of(
        cls, recording: str, title: str, artist: str, artist_mbids: frozenset[str], plays: int
    ) -> RadioSong:
        return cls(
            recording,
            artist,
            title,
            artist_match_key(artist),
            name_key(title),
            plain_title(title),
            artist_mbids,
            plays,
        )


class Joined(StrEnum):
    EXACT = "same artist and title"
    PLAIN = "same title, versions aside"
    MBID = "same title, artist by MusicBrainz id"
    NEW = "new"


@dataclass(frozen=True, slots=True)
class LiveMatch:
    joined: Joined
    song: RadioSong | None = None
    # Other recordings that matched as well: the most played was taken.
    passed_over: int = 0

    @property
    def ambiguous(self) -> bool:
        return self.passed_over > 0


class RadioSongs:
    """The radio's recordings, looked up the ways a setlist song can name one."""

    def __init__(self, songs: Iterable[RadioSong]) -> None:
        self._exact: dict[tuple[str, str], dict[str, RadioSong]] = defaultdict(dict)
        self._plain: dict[tuple[str, str], dict[str, RadioSong]] = defaultdict(dict)
        self._by_mbid: dict[tuple[str, str], dict[str, RadioSong]] = defaultdict(dict)
        for song in songs:
            self._exact[song.artist_key, song.title_key].setdefault(song.recording, song)
            self._plain[song.artist_key, song.plain].setdefault(song.recording, song)
            for mbid in song.artist_mbids:
                self._by_mbid[mbid, song.plain].setdefault(song.recording, song)

    def match(self, artist: str, artist_mbid: str | None, title: str) -> LiveMatch:
        """The recording a song played live is, tried from the surest way to the loosest;
        where several match one way, the most played, flagged."""
        artist_key, plain = artist_match_key(artist), plain_title(title)
        tries = [
            (Joined.EXACT, self._exact.get((artist_key, name_key(title)))),
            (Joined.PLAIN, self._plain.get((artist_key, plain))),
            (Joined.MBID, self._by_mbid.get((artist_mbid, plain)) if artist_mbid else None),
        ]
        for joined, found in tries:
            if found:
                ranked = sorted(found.values(), key=lambda song: (-song.plays, song.recording))
                return LiveMatch(joined, ranked[0], len(ranked) - 1)
        return LiveMatch(Joined.NEW)
