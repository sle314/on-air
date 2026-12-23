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
    # Set by a sync; a file written by hand may leave them out.
    mbid: str | None = None
    synced_at: datetime | None = None
    concerts: tuple[Concert, ...] = ()


_BAND_CONCERTS = TypeAdapter(BandConcerts)


def concerts_file(slug: str) -> Artifact[BandConcerts]:
    """A band's synced concerts, which each sync writes over."""
    return Artifact(f"{slug}.json", _BAND_CONCERTS)


def local_concerts_file(slug: str) -> Artifact[BandConcerts]:
    """A band's concerts written by hand, which no sync touches."""
    return Artifact(f"{slug}.local.json", _BAND_CONCERTS)


def read_concerts(store: JsonStore, slug: str) -> BandConcerts | None:
    """A band's synced concerts, or None when it was never synced."""
    return store.read(concerts_file(slug))


def read_band_concerts(store: JsonStore, slug: str) -> BandConcerts | None:
    """A band's concerts as they load: the synced ones, without notes, with those written by
    hand added and put in place of synced ones of the same id; None when the band has
    neither."""
    synced = read_concerts(store, slug)
    return with_local(synced and without_notes(synced), read_concerts_by_hand(store, slug))


def read_concerts_by_hand(store: JsonStore, slug: str) -> BandConcerts | None:
    """Only a band's concerts written by hand, or None when it has none."""
    return store.read(local_concerts_file(slug))


def without_notes(concerts: BandConcerts) -> BandConcerts:
    """The concerts with no note on them or their songs: notes in a synced file were written
    by the service's users, and none of what they write is kept."""
    return concerts.model_copy(
        update={"concerts": tuple(_concert_without_notes(c) for c in concerts.concerts)}
    )


def _concert_without_notes(concert: Concert) -> Concert:
    sets = tuple(
        part.model_copy(
            update={"songs": tuple(song.model_copy(update={"note": None}) for song in part.songs)}
        )
        for part in concert.sets
    )
    return concert.model_copy(update={"note": None, "sets": sets})


def with_local(synced: BandConcerts | None, local: BandConcerts | None) -> BandConcerts | None:
    if local is None or synced is None:
        return synced or local
    own = {concert.id: concert for concert in local.concerts}
    kept = [own.pop(concert.id, concert) for concert in synced.concerts]
    # Stable, so concerts on one date keep their order, those written by hand after.
    concerts = sorted([*kept, *own.values()], key=lambda concert: concert.date, reverse=True)
    return synced.model_copy(update={"concerts": tuple(concerts)})
