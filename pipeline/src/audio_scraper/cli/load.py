import asyncio
from typing import Annotated

import typer
from rich.table import Table

from audio_scraper.cli.runtime import configure_logging, console
from audio_scraper.config import Settings
from audio_scraper.db.changes import EpisodeChange, LoadChanges
from audio_scraper.db.load import load_all
from audio_scraper.db.lock import load_connection
from audio_scraper.db.migrate import is_local, migrate, pending
from audio_scraper.locks import file_lock
from audio_scraper.services.catalog import catalog_and_facts
from audio_scraper.services.site import refresh_site
from audio_scraper.storage import JsonStore

SHOWN = 10
# Two loads at once would ask every service twice and overwrite each other's answers.
FETCH_LOCK = ".fetch.lock"


def load_command(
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
    database_url = settings.database_url.get_secret_value()
    # Migrated before the fetching, which can take many minutes, so a site already expecting
    # the new schema never meets the old one meanwhile.
    with load_connection(database_url) as conn:
        applied = migrate(conn) if is_local(database_url) else pending(conn)
    # A hosted database is migrated only by the deploy, once the migration has passed its checks.
    if applied and not is_local(database_url):
        console.print(
            f"[red]This database still needs migrations: {', '.join(applied)}. Push them and let"
            " the deploy apply them, or run `audio-scraper migrate`, then load again.[/red]"
        )
        raise typer.Exit(1)
    # No connection is held while fetching, so a slow fetch never holds the load lock either.
    with file_lock(settings.catalog_dir / FETCH_LOCK, on_wait=_waiting_for_fetch):
        catalog, facts = asyncio.run(catalog_and_facts(settings, store, offline=offline))
    with load_connection(database_url) as conn:
        summary = load_all(conn, settings, catalog, facts, keep_facts=facts is None)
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
    if facts is None:
        console.print(
            "[red]Kept song and artist facts as they were: some saved answers are damaged;"
            " the log says which. They stay as they were until a load without --offline"
            " fetches everything it asks for.[/red]"
        )
    if summary.kept_credits:
        console.print(
            f"[red]Kept the artists of {summary.kept_credits} songs as they were: their"
            " artist names are unknown this time. A load without --offline asks again.[/red]"
        )
    if summary.skipped:
        console.print(
            f"[red]Skipped {summary.skipped} damaged or rejected files; the log says why.[/red]"
        )
    if summary.skipped or facts is None or refreshed is False:
        raise typer.Exit(1)


def _waiting_for_fetch() -> None:
    console.print("Waiting for another load to finish fetching…")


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
