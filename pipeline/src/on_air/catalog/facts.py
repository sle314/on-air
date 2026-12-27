"""What outside services tell us about songs and artists, in shapes that name no service, so
one can be swapped for another without touching the database or the site."""

from collections.abc import Callable, Iterable, Mapping, Sequence
from collections.abc import Set as AbstractSet
from dataclasses import dataclass, field
from typing import Literal, Protocol

from pydantic import BaseModel, ConfigDict, Field

from on_air.catalog.credits import Credit
from on_air.domain.models import Track
from on_air.domain.text import artist_match_key, name_key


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
    """A picture of an artist, with what the site must show to credit it: a photo, or a band's
    logo, which needs a plain backdrop as it may be drawn on nothing."""

    url: str
    kind: Literal["photo", "logo"] = "photo"
    page_url: str
    source: str
    author: str | None = None
    licence: str | None = None
    licence_url: str | None = None


class SongCover(_Fact):
    """The front cover of the release a song is best known from, and the page that credits it."""

    url: str
    page_url: str
    source: str


@dataclass(frozen=True)
class KnownFacts:
    """Song facts by track key, facts about artists no song ties to by folded name, artist
    photos by "service:id", countries set by hand by folded name, which win, and states by
    "service:id" for artists the other facts place nowhere."""

    songs: Mapping[str, SongFacts] = field(default_factory=dict)
    images: Mapping[str, ArtistImage] = field(default_factory=dict)
    artists: Mapping[str, ArtistFacts] = field(default_factory=dict)
    countries: Mapping[str, str] = field(default_factory=dict)
    # More states set by hand, by folded name, for an artist that belongs to several.
    also_in: Mapping[str, tuple[str, ...]] = field(default_factory=dict)
    places: Mapping[str, str] = field(default_factory=dict)
    # Covers by the song's recording, as "service:id".
    covers: Mapping[str, SongCover] = field(default_factory=dict)

    @property
    def acts(self) -> frozenset[str]:
        """The artists songs' facts name, by match key: each one artist, whatever its name."""
        return frozenset(
            artist_match_key(artist.name) for song in self.songs.values() for artist in song.artists
        )


class SongFactsSource(Protocol):
    complete: bool

    async def song_facts(self, tracks: Iterable[Track]) -> dict[str, SongFacts]:
        """What is known about each song, by track key."""
        ...


class ArtistFactsSource(Protocol):
    complete: bool

    async def artist_facts(self, names: Iterable[str]) -> dict[str, ArtistFacts]:
        """What is known about artists by name alone, by folded name; only a name that
        surely means one artist is answered."""
        ...


class ArtistImageSource(Protocol):
    complete: bool

    async def artist_images(self, artists: Iterable[ArtistFacts]) -> dict[str, ArtistImage]:
        """A photo for each artist that has one, by one of its ids as "service:id"."""
        ...


class ArtistCountrySource(Protocol):
    complete: bool

    async def artist_countries(self, artists: Iterable[ArtistFacts]) -> dict[str, str]:
        """The state today of each artist with no country that this source can place, by
        one of its ids as "service:id"."""
        ...


class ArtistItemSource(Protocol):
    complete: bool

    async def artist_items(self, songs: Mapping[str, Sequence[str]]) -> dict[str, str]:
        """The Wikidata item of artists no other source knows, by folded name, found
        through their songs; songs are each artist's song titles, by name."""
        ...


class SongCoverSource(Protocol):
    complete: bool

    async def song_covers(self, songs: Iterable[SongFacts]) -> dict[str, SongCover]:
        """A cover for each song that has one, by one of its recording's ids as "service:id"."""
        ...


class NoSongCovers:
    complete = True

    async def song_covers(self, songs: Iterable[SongFacts]) -> dict[str, SongCover]:  # noqa: ARG002
        return {}


class NoArtistItems:
    complete = True

    async def artist_items(self, songs: Mapping[str, Sequence[str]]) -> dict[str, str]:  # noqa: ARG002
        return {}


def id_keys(ids: Mapping[str, str]) -> list[str]:
    return [f"{service}:{value}" for service, value in sorted(ids.items())]


async def gather_facts(
    tracks: Iterable[Track],
    credits_of: Callable[[Track, AbstractSet[str]], list[Credit]],
    sources: FactSources,
    bands: Iterable[str],
) -> KnownFacts:
    """Song facts first; then, by name, artists those don't name the way we do, e.g. "Bob
    Marley" credited on a song as "Bob Marley & The Wailers", and the bands, which may be
    credited on no radio song; then their photos, and states for those of them the facts place
    nowhere; and the songs' covers."""
    played = list(tracks)
    found = await sources.songs.song_facts(played)
    named = [artist for song in found.values() for artist in song.artists]
    tied = KnownFacts(songs=found).acts
    songs_of: dict[str, set[str]] = {name: set() for name in bands}
    for track in played:
        for credit in credits_of(track, tied):
            songs_of.setdefault(credit.name, set()).add(track.title)
    untied = sorted(name for name in songs_of if artist_match_key(name) not in tied)
    by_name = await sources.artists.artist_facts(untied)
    unknown = {
        name: sorted(songs_of[name])
        for name in untied
        if songs_of[name] and name_key(name) not in by_name
    }
    items = await sources.items.artist_items(unknown)
    by_name |= {
        key: ArtistFacts(name=name, ids={"wikidata": item})
        for name in unknown
        if (item := items.get(key := name_key(name)))
    }
    artists = [*named, *by_name.values()]
    images = await sources.images.artist_images(artists)
    places = await sources.countries.artist_countries(artists)
    covers = await sources.covers.song_covers(found.values())
    return KnownFacts(found, images, by_name, places=places, covers=covers)


@dataclass(frozen=True, slots=True)
class FactSources:
    """A source whose lookups failed is not complete: they are asked again next time."""

    songs: SongFactsSource
    artists: ArtistFactsSource
    images: ArtistImageSource
    countries: ArtistCountrySource
    # For the artists the others don't know, when a service that can find them is set up.
    items: ArtistItemSource = field(default_factory=NoArtistItems)
    covers: SongCoverSource = field(default_factory=NoSongCovers)

    @property
    def complete(self) -> bool:
        sources = (self.songs, self.artists, self.images, self.countries, self.items, self.covers)
        return all(source.complete for source in sources)
