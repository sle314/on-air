import asyncio
import logging
from typing import Annotated

import httpx
import typer
from pydantic import ValidationError
from rich.markup import escape
from rich.table import Table

from on_air.catalog.musicbrainz_api import MusicBrainz
from on_air.cli.runtime import configure_logging, console
from on_air.config import Settings
from on_air.context import MUSICBRAINZ_INTERVAL_S
from on_air.domain.albums import albums_file
from on_air.domain.bands import Band
from on_air.http import create_client
from on_air.services.albums import fetch_band_albums
from on_air.storage import JsonStore
from on_air.throttle import Throttle

LOG = logging.getLogger(__name__)


def albums_command(
    slug: Annotated[
        str | None, typer.Argument(help="Band file name in bands/; every band when left out")
    ] = None,
) -> None:
    """Fetch the studio albums of the bands in bands/ and the songs of each as first released,
    from MusicBrainz into data/albums, one plain file per band. Run again when a band
    releases one; `load` then counts which of their songs a visitor heard live."""
    settings = Settings()
    paths = [settings.band_file(slug)] if slug else sorted(settings.bands_dir.glob("*.toml"))
    configure_logging()
    failed = asyncio.run(_fetch(settings, [Band.load(path) for path in paths]))
    for message in failed:
        console.print(f"[red]{message}[/red]")
    if failed:
        raise typer.Exit(1)


async def _fetch(settings: Settings, bands: list[Band]) -> list[str]:
    store = JsonStore(settings.albums_dir)
    table = Table("Band", "Albums", "Songs", "Saved to")
    failed: list[str] = []
    async with create_client() as http:
        lookups = MusicBrainz(http, Throttle(MUSICBRAINZ_INTERVAL_S))
        for band in bands:
            try:
                found = await fetch_band_albums(lookups, band)
            except (httpx.HTTPError, ValidationError) as error:
                LOG.warning("band_albums_failed", extra={"band": band.slug}, exc_info=True)
                failed.append(
                    escape(f"{band.slug}: {error or type(error).__name__}; kept what was saved.")
                )
                continue
            path = store.write(albums_file(band.slug), found)
            songs = sum(len(album.songs) for album in found.albums)
            table.add_row(band.slug, str(len(found.albums)), str(songs), str(path))
    console.print(table)
    return failed
