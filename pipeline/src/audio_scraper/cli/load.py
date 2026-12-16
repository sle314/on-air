import asyncio
from typing import Annotated

import psycopg
import typer
from rich.table import Table

from audio_scraper.catalog.facts import KnownFacts, gather_facts
from audio_scraper.catalog.store import Catalog, read_catalog
from audio_scraper.cli.runtime import configure_logging, console
from audio_scraper.config import Settings
from audio_scraper.context import fact_sources, open_catalog
from audio_scraper.db.changes import EpisodeChange, LoadChanges
from audio_scraper.db.load import load_all
from audio_scraper.db.lock import exclusive_load
from audio_scraper.db.migrate import migrate
from audio_scraper.services.catalog import played_tracks, refresh_catalog
from audio_scraper.services.site import refresh_site
from audio_scraper.storage import JsonStore

SHOWN = 10


def load(
    *,
    offline: Annotated[
        bool,
        typer.Option(help="Use only song and artist details fetched before."),
    ] = False,
    every: Annotated[
        bool, typer.Option("--all", help=f"List every change, not only the first {SHOWN}.")
    ] = False,
) -> None:
    """Load every show and finished analysis into the database; safe to run again. Song
    details missing from a scan, and artist names, are fetched first."""
    configure_logging()
    settings = Settings()
    store = JsonStore(settings.catalog_dir)
    with psycopg.connect(settings.database_url, autocommit=True) as conn, exclusive_load(conn):
        # Migrated before the fetching, which can take many minutes, so a site already
        # expecting the new schema never meets the old one meanwhile.
        applied = migrate(conn)
        catalog, facts = _saved(settings, store) if offline else _refreshed(settings, store)
        summary = load_all(conn, settings, catalog, facts)
    if applied:
        console.print(f"Applied migrations: {', '.join(applied)}")
    console.print(
        f"Loaded {summary.shows} shows, {summary.episodes} listed episodes,"
        f" {summary.analysed} analysed episodes and {summary.plays} plays."
    )
    _print_changes(summary.changes, every=every)
    refreshed = refresh_site(settings)
    if refreshed:
        console.print("Refreshed the site.")
    elif refreshed is False:
        console.print("[red]Could not refresh the site; the log says why.[/red]")
    if summary.skipped:
        console.print(
            f"[red]Skipped {summary.skipped} damaged or rejected files; the log says why.[/red]"
        )
    if summary.skipped or refreshed is False:
        raise typer.Exit(1)


def _print_changes(changes: LoadChanges, *, every: bool) -> None:
    if changes.nothing:
        console.print("Nothing new since the last load.")
        return
    if changes.shows:
        console.print(f"New shows: {', '.join(changes.shows)}")
    sections = (
        ("Newly analysed", changes.analysed),
        ("Analysed again, with changed songs", changes.reanalysed),
        ("Newly listed", changes.listed),
    )
    for title, episodes in sections:
        if episodes:
            console.print(_episode_table(title, episodes, every=every))


def _episode_table(title: str, episodes: tuple[EpisodeChange, ...], *, every: bool) -> Table:
    shown = episodes if every else episodes[:SHOWN]
    hidden = len(episodes) - len(shown)
    table = Table(
        title=f"{title}: {len(episodes)}",
        caption=f"and {hidden} more; --all lists them" if hidden else None,
    )
    for column in ("Aired", "Episode", "Songs"):
        table.add_column(column)
    for episode in shown:
        table.add_row(str(episode.aired), episode.title, str(episode.songs))
    return table


def _saved(settings: Settings, store: JsonStore) -> tuple[Catalog, KnownFacts]:
    catalog = read_catalog(store)
    sources = fact_sources(store, None)
    tracks = map(catalog.track, played_tracks(settings))
    return catalog, asyncio.run(gather_facts(tracks, sources.songs, sources.images))


def _refreshed(settings: Settings, store: JsonStore) -> tuple[Catalog, KnownFacts]:
    async def main() -> tuple[Catalog, KnownFacts]:
        async with open_catalog(settings, store) as (details, artists, sources):
            tracks = played_tracks(settings)
            catalog = await refresh_catalog(store, tracks, details, artists)
            facts = await gather_facts(map(catalog.track, tracks), sources.songs, sources.images)
            return catalog, facts

    return asyncio.run(main())
