from dataclasses import dataclass

from on_air.domain.bands import Band
from on_air.domain.concerts import ConcertSong
from on_air.domain.models import Track
from on_air.domain.text import artist_match_key, name_key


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

    @property
    def track(self) -> Track:
        """The song of its own the load writes when no radio recording is this one."""
        return Track(key=self.track_key, title=self.title, artist=self.artist)


def credit_of(song: ConcertSong, band_name: str, band: Band) -> LiveCredit:
    # A cover is the song of the artist who wrote it, as the radio credits it.
    title = band.titles.get(song.title, song.title)
    if song.artist is not None:
        return LiveCredit(song.artist, song.artist_mbid, title, cover=True)
    return LiveCredit(band_name, band.mbid, title, cover=False)
