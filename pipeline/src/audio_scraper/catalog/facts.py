"""What outside services tell us about songs and artists, in shapes that name no service, so
one can be swapped for another without touching the database or the site."""

from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from typing import Protocol

from pydantic import BaseModel, ConfigDict, Field

from audio_scraper.domain.models import Track


class _Fact(BaseModel):
    model_config = ConfigDict(frozen=True)


class ArtistFacts(_Fact):
    name: str
    # The artist's id at each service that knows it, e.g. {"musicbrainz": ..., "wikidata": ...}.
    ids: Mapping[str, str] = Field(default_factory=dict)
    # The state the artist belongs to today, as an ISO 3166 code.
    country: str | None = None


class SongFacts(_Fact):
    # The recording's id at each service that knows it.
    ids: Mapping[str, str] = Field(default_factory=dict)
    # "1985", "1985-05" or "1985-05-12".
    first_released: str | None = None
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
    """Song facts by track key, and artist photos by "service:id"."""

    songs: Mapping[str, SongFacts] = field(default_factory=dict)
    images: Mapping[str, ArtistImage] = field(default_factory=dict)


class SongFactsSource(Protocol):
    async def song_facts(self, tracks: Iterable[Track]) -> dict[str, SongFacts]:
        """What is known about each song, by track key."""
        ...


class ArtistImageSource(Protocol):
    async def artist_images(self, artists: Iterable[ArtistFacts]) -> dict[str, ArtistImage]:
        """A photo for each artist that has one, by one of its ids as "service:id"."""
        ...


def id_keys(ids: Mapping[str, str]) -> list[str]:
    return [f"{service}:{value}" for service, value in sorted(ids.items())]


async def gather_facts(
    tracks: Iterable[Track], songs: SongFactsSource, images: ArtistImageSource
) -> KnownFacts:
    found = await songs.song_facts(tracks)
    artists = [artist for song in found.values() for artist in song.artists]
    return KnownFacts(found, await images.artist_images(artists))
