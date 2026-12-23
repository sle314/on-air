"""A band's concerts as this project keeps them: plain data, whichever service listed them."""

from datetime import date, datetime

from pydantic import TypeAdapter

from on_air.domain.models import Model
from on_air.storage import Artifact, JsonStore


class City(Model):
    # Ids tell apart places of one name; whoever listed the concert gave them.
    id: str | None = None
    name: str
    state: str | None = None
    # ISO 3166 code.
    country: str | None = None


class Venue(Model):
    id: str | None = None
    name: str
    city: City | None = None


class ConcertSong(Model):
    title: str
    # Whoever wrote a cover, and their MusicBrainz id; None for the band's own song.
    artist: str | None = None
    artist_mbid: str | None = None
    tape: bool = False
    guest: str | None = None
    note: str | None = None

    @property
    def cover(self) -> bool:
        return self.artist is not None

    @property
    def counted(self) -> bool:
        """Played by the band and named: a tape or a song nobody named is shown, never
        counted."""
        return not self.tape and bool(self.title.strip())


class ConcertSet(Model):
    name: str | None = None
    # Which encore: 1 for the first; None for a main set.
    encore: int | None = None
    songs: tuple[ConcertSong, ...] = ()


class Concert(Model):
    id: str
    date: date
    venue: Venue | None = None
    tour: str | None = None
    note: str | None = None
    sets: tuple[ConcertSet, ...] = ()

    @property
    def songs(self) -> list[ConcertSong]:
        return [song for part in self.sets for song in part.songs]


class BandConcerts(Model):
    """Every concert of a band, newest first."""

    band: str
    mbid: str
    synced_at: datetime
    concerts: tuple[Concert, ...] = ()


def concerts_file(slug: str) -> Artifact[BandConcerts]:
    return Artifact(f"{slug}.json", TypeAdapter(BandConcerts))


def read_concerts(store: JsonStore, slug: str) -> BandConcerts | None:
    """A band's saved concerts, or None when it was never synced."""
    return store.read(concerts_file(slug))
