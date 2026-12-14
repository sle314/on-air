import asyncio
from typing import Annotated

import psycopg
import typer

from audio_scraper.catalog.store import Catalog, read_catalog
from audio_scraper.cli.runtime import configure_logging, console
from audio_scraper.config import Settings
from audio_scraper.context import open_catalog
from audio_scraper.db.load import load_all
from audio_scraper.db.lock import exclusive_load
from audio_scraper.db.migrate import migrate
from audio_scraper.services.catalog import played_tracks, refresh_catalog
from audio_scraper.storage import JsonStore


def load(
    *,
    offline: Annotated[
        bool, typer.Option(help="Use only song and artist details fetched before.")
    ] = False,
) -> None:
    """Load every show and finished analysis into the database; safe to run again. Song
    details missing from a scan, and artist names, are fetched first."""
    configure_logging()
    settings = Settings()
    store = JsonStore(settings.catalog_dir)
    catalog = read_catalog(store) if offline else _refreshed(settings, store)
    with psycopg.connect(settings.database_url, autocommit=True) as conn, exclusive_load(conn):
        applied = migrate(conn)
        summary = load_all(conn, settings, catalog)
    if applied:
        console.print(f"Applied migrations: {', '.join(applied)}")
    console.print(
        f"Loaded {summary.shows} shows, {summary.episodes} listed episodes,"
        f" {summary.analysed} analysed episodes and {summary.plays} plays."
    )
    if summary.skipped:
        console.print(
            f"[red]Skipped {summary.skipped} damaged or rejected files; the log says why.[/red]"
        )
        raise typer.Exit(1)


def _refreshed(settings: Settings, store: JsonStore) -> Catalog:
    async def main() -> Catalog:
        async with open_catalog(settings) as (details, artists):
            return await refresh_catalog(store, played_tracks(settings), details, artists)

    return asyncio.run(main())
