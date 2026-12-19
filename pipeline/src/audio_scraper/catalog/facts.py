"""What outside services tell us about songs and artists, in shapes that name no service, so
one can be swapped for another without touching the database or the site."""

from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field
from typing import Protocol

from pydantic import BaseModel, ConfigDict, Field

from audio_scraper.catalog.credits import Credit
from audio_scraper.domain.models import Track
from audio_scraper.domain.text import artist_match_key


class _Fact(BaseModel):
    model_config = ConfigDict(frozen=True)


class ArtistFacts(_Fact):
    name: str
    # The artist's id at each service that knows it, e.g. {"musicbrainz": ..., "wikidata": ...}.
    ids: Mapping[str, str] = Field(default_factory=dict)
    # The state the artist belongs to today, as an ISO 3166 code.
    country: str | None = None
    # When a band or other group formed: "1977", "1977-05" or "1977-05-12". Left out for a
    # person, whose start date is a birth date.
    began: str | None = None


class SongFacts(_Fact):
    # The recording's id at each service that knows it.
    ids: Mapping[str, str] = Field(default_factory=dict)
    # "1985", "1985-05" or "1985-05-12".
    first_released: str | None = None
    # The ISO 3166 code of the state the first release came out in, "YU" or "XC" included.
    first_released_in: str | None = None
    artists: tuple[ArtistFacts, ...] = ()


class ArtistImage(_Fact):
    """A photo of an artist, with what the site must show to credit it."""

    url: str
    page_url: str
    source: str
    author: str | None = None
    licence: str | None = None
    licence_url: str | None = None


@dataclass(frozen=True)
class KnownFacts:
    """Song facts by track key, facts about artists no song ties to by folded name, artist
    photos by "service:id", and countries set by hand by folded name, which win."""

    songs: Mapping[str, SongFacts] = field(default_factory=dict)
    images: Mapping[str, ArtistImage] = field(default_factory=dict)
    artists: Mapping[str, ArtistFacts] = field(default_factory=dict)
    countries: Mapping[str, str] = field(default_factory=dict)


class SongFactsSource(Protocol):
    skipped: int

    async def song_facts(self, tracks: Iterable[Track]) -> dict[str, SongFacts]:
        """What is known about each song, by track key."""
        ...


class ArtistFactsSource(Protocol):
    skipped: int

    async def artist_facts(self, names: Iterable[str]) -> dict[str, ArtistFacts]:
        """What is known about artists by name alone, by folded name; only a name that
        surely means one artist is answered."""
        ...


class ArtistImageSource(Protocol):
    skipped: int

    async def artist_images(self, artists: Iterable[ArtistFacts]) -> dict[str, ArtistImage]:
        """A photo for each artist that has one, by one of its ids as "service:id"."""
        ...


def id_keys(ids: Mapping[str, str]) -> list[str]:
    return [f"{service}:{value}" for service, value in sorted(ids.items())]


async def gather_facts(
    tracks: Iterable[Track],
    credits_of: Callable[[Track], list[Credit]],
    sources: FactSources,
) -> KnownFacts:
    """Song facts first; then, by name, artists those don't name the way we do, e.g. "Bob
    Marley" credited on a song as "Bob Marley & The Wailers"; then their photos."""
    played = list(tracks)
    found = await sources.songs.song_facts(played)
    named = [artist for song in found.values() for artist in song.artists]
    tied = {artist_match_key(artist.name) for artist in named}
    ours = {credit.name for track in played for credit in credits_of(track)}
    by_name = await sources.artists.artist_facts(
        sorted(name for name in ours if artist_match_key(name) not in tied)
    )
    images = await sources.images.artist_images([*named, *by_name.values()])
    return KnownFacts(found, images, by_name)


@dataclass(frozen=True, slots=True)
class FactSources:
    """Each source counts in skipped the lookups that failed, to be asked again next time."""

    songs: SongFactsSource
    artists: ArtistFactsSource
    images: ArtistImageSource

    @property
    def complete(self) -> bool:
        return not (self.songs.skipped or self.artists.skipped or self.images.skipped)
