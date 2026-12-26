import asyncio
from datetime import UTC, datetime
from typing import Annotated

import typer
from rich.table import Table

from on_air.catalog.musicbrainz_api import MusicBrainz
from on_air.cli.migrate import newer_database_message
from on_air.cli.runtime import configure_logging, console
from on_air.config import Settings
from on_air.context import MUSICBRAINZ_INTERVAL_S
from on_air.db.changes import EpisodeChange, LoadChanges
from on_air.db.live import LiveSummary
from on_air.db.load import LoadSummary, load_all
from on_air.db.lock import load_connection
from on_air.db.migrate import NewerDatabaseError, is_local, migrate, pending
from on_air.domain.bands import Band
from on_air.http import create_client
from on_air.locks import file_lock
from on_air.services.albums import refresh_albums
from on_air.services.catalog import catalog_and_facts
from on_air.services.site import refresh_site
from on_air.storage import JsonStore
from on_air.throttle import Throttle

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
    accept_removals: Annotated[
        bool,
        typer.Option(
            help="Delete a band's concerts gone from its saved setlists even when they are"
            " more than a few: a load keeps them otherwise, in case the fetch went wrong."
        ),
    ] = False,
) -> None:
    """Load every show and finished analysis into the database; safe to run again. Song
    details missing from a scan, artist names, and bands' albums not fetched in a month are
    fetched first."""
    configure_logging()
    settings = Settings()
    store = JsonStore(settings.catalog_dir)
    database_url = settings.database_url.get_secret_value()
    # Migrated before the fetching, which can take many minutes, so a site already expecting
    # the new schema never meets the old one meanwhile.
    try:
        with load_connection(database_url) as conn:
            local = is_local(conn)
            migrations = migrate(conn) if local else pending(conn)
    except NewerDatabaseError as error:
        console.print(newer_database_message(error))
        raise typer.Exit(1) from None
    # A hosted database is migrated only by the deploy, once the migration has passed its checks.
    if migrations and not local:
        console.print(
            f"[red]This database still needs migrations: {', '.join(migrations)}. Push them, let"
            " the deploy apply them once they pass the checks, then load again.[/red]"
        )
        raise typer.Exit(1)
    # No connection is held while fetching, so a slow fetch never holds the load lock either.
    with file_lock(settings.catalog_dir / FETCH_LOCK, on_wait=_waiting_for_fetch):
        catalog, facts, fetched_all = asyncio.run(
            catalog_and_facts(settings, store, offline=offline, by_hand_only=not local)
        )
        albums_failed = [] if offline else asyncio.run(_refresh_albums(settings))
    with load_connection(database_url) as conn:
        # Synced concerts stay local: their data may not be published.
        summary = load_all(
            conn,
            settings,
            catalog,
            facts,
            keep_facts=facts is None,
            by_hand_only=not local,
            accept_removals=accept_removals,
        )
    if migrations:
        console.print(f"Applied migrations: {', '.join(migrations)}")
    console.print(
        f"Loaded {summary.shows} shows, {summary.episodes} listed episodes,"
        f" {summary.analysed} analysed episodes and {summary.plays} plays."
    )
    _print_changes(summary.changes, every=every)
    _print_live(summary.live, local=local)
    refreshed = refresh_site(settings)
    if refreshed:
        console.print("Refreshed the site.")
    elif refreshed is False:
        console.print("[red]Could not refresh the site; the log says why.[/red]")
    if not offline and not fetched_all and facts is not None:
        console.print(
            "[red]Some songs' details or outside facts weren't fetched: a service failed or"
            " was down; the log says which. The next load without --offline asks again.[/red]"
        )
    _print_kept(summary, facts_kept=facts is None, albums_failed=albums_failed)
    if summary.skipped or facts is None or refreshed is False:
        raise typer.Exit(1)


def _print_kept(summary: LoadSummary, *, facts_kept: bool, albums_failed: list[str]) -> None:
    """What this load left as it was, and why."""
    if facts_kept:
        console.print(
            "[red]Kept song and artist facts as they were: some saved answers or a band's"
            " concerts file are damaged; the log says which. They stay so until those concerts"
            " can be read and a load without --offline fetches everything it asks for.[/red]"
        )
    if summary.kept_credits:
        console.print(
            f"[red]Kept the artists of {summary.kept_credits} songs as they were: their"
            " artist names are unknown this time. A load without --offline asks again.[/red]"
        )
    if albums_failed:
        console.print(
            f"[red]Didn't fetch the albums of {', '.join(albums_failed)}; their saved albums,"
            " if any, stay. The log says why; the next load without --offline asks again.[/red]"
        )
    if summary.skipped:
        console.print(
            f"[red]Skipped {summary.skipped} damaged or rejected files; the log says why.[/red]"
        )


async def _refresh_albums(settings: Settings) -> list[str]:
    bands = [Band.load(path) for path in sorted(settings.bands_dir.glob("*.toml"))]
    async with create_client() as http:
        lookups = MusicBrainz(http, Throttle(MUSICBRAINZ_INTERVAL_S))
        return await refresh_albums(
            lookups, JsonStore(settings.albums_dir), bands, now=datetime.now(UTC)
        )


def _print_live(live: LiveSummary, *, local: bool) -> None:
    if not local:
        console.print(
            "Left out synced concerts: a hosted database gets only those written by hand"
            " (<band>.local.json)."
        )
    if live.bands:
        console.print(
            f"Loaded {live.bands} bands, {live.concerts} concerts and {live.played} songs played."
        )
    if live.unreadable:
        console.print(
            f"[red]Can't read the concerts or albums file of {', '.join(live.unreadable)}:"
            " those concerts or albums stay as last loaded.[/red]"
        )
    if live.unfetched:
        console.print(
            f"No setlists saved yet for {', '.join(live.unfetched)}:"
            " `on-air setlists` fetches them."
        )
    for slug, count in live.kept_removed.items():
        console.print(
            f"[red]Kept {count} concerts of {slug} gone from its setlists: too many to delete"
            " unasked. Fetch again, or load with --accept-removals.[/red]"
        )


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
