"""A band's albums as this project keeps them: plain data, whichever service listed them."""

from datetime import datetime
from typing import Literal

from pydantic import TypeAdapter

from on_air.domain.models import Model
from on_air.storage import Artifact, JsonStore


class Album(Model):
    id: str
    title: str
    kind: Literal["album", "ep"] = "album"
    # As precise as known: "2017", "2017-08" or "2017-08-25".
    released: str | None = None
    songs: tuple[str, ...] = ()


# Raised when the way albums are picked changes, so files picked the old way are fetched again.
PICKED_BY = 5


class BandAlbums(Model):
    """A band's studio albums and EPs, oldest first."""

    # The band's MusicBrainz id, as its band file named it when they were fetched.
    mbid: str
    synced_at: datetime
    picked_by: int = 1
    albums: tuple[Album, ...] = ()


_BAND_ALBUMS = TypeAdapter(BandAlbums)


def albums_file(slug: str) -> Artifact[BandAlbums]:
    return Artifact(f"{slug}.json", _BAND_ALBUMS)


def read_band_albums(store: JsonStore, slug: str) -> BandAlbums | None:
    """None when the band's albums were never fetched."""
    return store.read(albums_file(slug))
