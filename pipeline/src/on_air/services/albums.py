import logging
from collections.abc import Iterable
from datetime import UTC, datetime, timedelta
from typing import Protocol

import httpx
from pydantic import ValidationError

from on_air.answers import Record
from on_air.catalog.musicbrainz_albums import band_albums, picked_from, studio_albums
from on_air.domain.albums import PICKED_BY, BandAlbums, albums_file
from on_air.domain.bands import Band
from on_air.failures import FailureStreak
from on_air.storage import JsonStore

LOG = logging.getLogger(__name__)

# Bands rarely release albums, so a month-old answer is asked again, not every load's.
REFRESH_AFTER = timedelta(days=30)


class AlbumLookups(Protocol):
    async def album_groups(self, mbid: str) -> list[Record]: ...

    async def releases(self, group_id: str) -> list[Record]: ...


async def fetch_band_albums(lookups: AlbumLookups, band: Band) -> BandAlbums:
    """The band's studio albums and EPs, each with every song any of its releases has."""
    picked = []
    for group in studio_albums(await lookups.album_groups(band.mbid)):
        album = picked_from(group, await lookups.releases(group.id))
        if album is None:
            LOG.info("album_without_songs", extra={"band": band.slug, "album": group.id})
            continue
        picked.append(album)
    return BandAlbums(
        mbid=band.mbid,
        synced_at=datetime.now(UTC),
        picked_by=PICKED_BY,
        albums=tuple(band_albums(picked)),
    )


async def refresh_albums(
    lookups: AlbumLookups, store: JsonStore, bands: Iterable[Band], *, now: datetime
) -> list[str]:
    """Fetches the albums of each band never fetched, fetched for another id or picked another
    way, or fetched over REFRESH_AFTER ago, saving each band's as it comes; gives the bands
    not fetched, which keep what was saved: those whose fetch failed, and once MusicBrainz
    keeps failing, the rest that were due."""
    due = [band for band in bands if _is_due(store, band, now)]
    failed: list[str] = []
    failures = FailureStreak()
    for index, band in enumerate(due):
        try:
            store.write(albums_file(band.slug), await fetch_band_albums(lookups, band))
        except (httpx.HTTPError, ValidationError) as error:
            LOG.warning("band_albums_failed", extra={"band": band.slug}, exc_info=True)
            failed.append(band.slug)
            # Asked again every load, an answer that never parses mustn't count as an outage.
            if isinstance(error, ValidationError):
                failures.succeeded()
            elif failures.failed():
                rest = [band.slug for band in due[index + 1 :]]
                LOG.warning("band_albums_stopped", extra={"not_asked": len(rest)})
                return [*failed, *rest]
        else:
            failures.succeeded()
    return failed


def _is_due(store: JsonStore, band: Band, now: datetime) -> bool:
    saved = store.read_cache(albums_file(band.slug))
    return not (
        saved
        and saved.mbid == band.mbid
        and saved.picked_by == PICKED_BY
        and now - saved.synced_at < REFRESH_AFTER
    )
