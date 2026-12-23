from dataclasses import dataclass

from on_air.domain.bands import Band
from on_air.domain.text import artist_match_key, name_key
from on_air.setlists.answers import Setlist, Song


@dataclass(frozen=True, slots=True)
class LiveCredit:
    """Whose song a setlist song is, under the title it should read."""

    artist: str
    artist_mbid: str | None
    title: str
    cover: bool

    @property
    def key(self) -> tuple[str, str]:
        return artist_match_key(self.artist), name_key(self.title)

    @property
    def track_key(self) -> str:
        """The key of a song known only from concerts, whatever service listed it."""
        artist, title = self.key
        return f"live:{artist}|{title}"


def counted(song: Song) -> bool:
    """Played by the band and named: a tape or a song nobody named is shown, never counted."""
    return not song.tape and bool(song.name.strip())


def credit_of(song: Song, setlist: Setlist, band: Band) -> LiveCredit:
    # A cover is the song of the artist who wrote it, as the radio credits it.
    artist = song.cover or setlist.artist
    artist_mbid = artist.mbid or (None if song.cover else band.mbid)
    title = band.titles.get(song.name, song.name)
    return LiveCredit(artist.name, artist_mbid, title, cover=song.cover is not None)
