import logging
from datetime import UTC, datetime
from typing import Protocol

from on_air.answers import Record
from on_air.catalog.musicbrainz_albums import album_of, studio_albums
from on_air.domain.albums import BandAlbums
from on_air.domain.bands import Band

LOG = logging.getLogger(__name__)


class AlbumLookups(Protocol):
    async def album_groups(self, mbid: str) -> list[Record]: ...

    async def releases(self, group_id: str) -> list[Record]: ...


async def fetch_band_albums(lookups: AlbumLookups, band: Band) -> BandAlbums:
    """The band's studio albums as first released, asked afresh each time."""
    albums = []
    for group in studio_albums(await lookups.album_groups(band.mbid)):
        album = album_of(group, await lookups.releases(group.id))
        if album is None:
            LOG.info("album_without_songs", extra={"band": band.slug, "album": group.id})
            continue
        albums.append(album)
    return BandAlbums(mbid=band.mbid, synced_at=datetime.now(UTC), albums=tuple(albums))
