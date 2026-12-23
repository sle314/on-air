import re
from collections import Counter
from dataclasses import dataclass, field

from on_air.domain.bands import Band
from on_air.domain.text import fold
from on_air.setlists.answers import Setlist
from on_air.setlists.matching import LiveMatch, RadioSongs
from on_air.setlists.songs import counted, credit_of

# Titles that may name several songs played as one: "A / B", "Medley".
_MEDLEY = re.compile(r"\s/\s|\bmedley\b")


@dataclass
class LiveSong:
    artist: str
    title: str
    cover: bool
    match: LiveMatch
    performances: int = 0
    concerts: set[str] = field(default_factory=set)


@dataclass
class SetlistReport:
    """What a band's saved setlists hold, and how their songs would join the radio's."""

    band: str
    concerts: int = 0
    empty: int = 0
    performances: int = 0
    tapes: int = 0
    nameless: int = 0
    songs: list[LiveSong] = field(default_factory=list)

    def by_join(self) -> Counter[str]:
        return Counter(song.match.joined.value for song in self.songs)

    @property
    def ambiguous(self) -> list[LiveSong]:
        return [song for song in self.songs if song.match.ambiguous]

    @property
    def medleys(self) -> list[LiveSong]:
        return [song for song in self.songs if _MEDLEY.search(fold(song.title))]


def report(band: Band, setlists: list[Setlist], radio: RadioSongs) -> SetlistReport:
    found = SetlistReport(band=setlists[0].artist.name if setlists else band.slug)
    songs: dict[tuple[str, str], LiveSong] = {}
    for setlist in setlists:
        found.concerts += 1
        played = setlist.songs
        if not played:
            found.empty += 1
        for song in played:
            if song.tape:
                found.tapes += 1
            elif not counted(song):
                found.nameless += 1
            else:
                found.performances += 1
                credit = credit_of(song, setlist, band)
                if credit.key not in songs:
                    match = radio.match(credit.artist, credit.artist_mbid, credit.title)
                    songs[credit.key] = LiveSong(credit.artist, credit.title, credit.cover, match)
                live = songs[credit.key]
                live.performances += 1
                live.concerts.add(setlist.id)
    found.songs = sorted(songs.values(), key=lambda song: (-song.performances, song.title))
    return found
