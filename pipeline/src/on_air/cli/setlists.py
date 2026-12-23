import asyncio
import logging
from dataclasses import dataclass, field
from typing import Annotated

import httpx
import psycopg
import typer
from pydantic import ValidationError
from rich.markup import escape
from rich.table import Table
from rich.text import Text

from on_air.cli.runtime import configure_logging, console
from on_air.config import Settings
from on_air.db.radio_songs import radio_songs
from on_air.domain.bands import Band
from on_air.domain.concerts import concerts_file, read_band_concerts
from on_air.setlists.budget import BudgetSpentError, DailyBudget
from on_air.setlists.client import SetlistFm, create_setlistfm_client
from on_air.setlists.fetch import (
    IncompleteFetchError,
    Stores,
    convert_answers,
    fetch_band,
)
from on_air.setlists.matching import RadioSongs
from on_air.setlists.report import LiveSong, SetlistReport, report
from on_air.storage import JsonStore
from on_air.throttle import SharedPace, Throttle

LOG = logging.getLogger(__name__)


def setlists_command(
    slug: Annotated[
        str | None, typer.Argument(help="Band file name in bands/; every band when left out")
    ] = None,
    *,
    show_report: Annotated[
        bool,
        typer.Option(
            "--report",
            help="Fetch nothing: show what the saved setlists hold and how their songs would"
            " join the radio's, read from the database.",
        ),
    ] = False,
    full: Annotated[
        bool,
        typer.Option(
            help="Read every page, not only up to the first page with nothing new: finds"
            " setlists edited or deleted further back."
        ),
    ] = False,
) -> None:
    """Sync the concerts of the bands in bands/ from setlist.fm into data/concerts, one plain
    file per band; bands with `sync = false`, and concerts written by hand in
    data/concerts/<band>.local.json, are left as they are. Needs a setlist.fm API key in .env;
    never sends more than SETLISTFM_DAILY_BUDGET requests in any 24 hours."""
    settings = Settings()
    paths = [settings.band_file(slug)] if slug else sorted(settings.bands_dir.glob("*.toml"))
    bands = [Band.load(path) for path in paths]
    for band in bands:
        if convert_answers(band, _stores(settings, band)):
            console.print(f"Converted the saved setlists of {band.slug} to concerts.")
    if show_report:
        _report(settings, bands)
        return
    api_key = settings.setlistfm_api_key
    if api_key is None:
        console.print("Set AUDIO_SCRAPER_SETLISTFM_API_KEY in .env.")
        raise typer.Exit(1)
    budget = DailyBudget(JsonStore(settings.setlists_dir), settings.setlistfm_daily_budget)
    configure_logging()

    synced = [band for band in bands if band.sync]
    done = asyncio.run(_sync(settings, synced, api_key.get_secret_value(), budget, full=full))
    console.print(done.table)
    console.print(f"setlist.fm requests in the last 24 hours: {budget.used} of {budget.limit}.")
    for message in done.failed:
        console.print(f"[red]{message}[/red]")
    if done.failed:
        raise typer.Exit(1)


async def _sync(
    settings: Settings, bands: list[Band], api_key: str, budget: DailyBudget, *, full: bool
) -> _Fetched:
    throttle = Throttle(
        settings.setlistfm_interval_s, shared=SharedPace(settings.pace_dir / "setlistfm")
    )
    done = _Fetched()
    async with create_setlistfm_client(api_key, budget) as http:
        service = SetlistFm(http, throttle)
        for band in bands:
            stores = _stores(settings, band)
            try:
                fetched = await fetch_band(service, band, stores, full=full)
            except BudgetSpentError as error:
                done.failed.append(f"Stopped at {band.slug}: {error}; run again tomorrow.")
                break
            except (IncompleteFetchError, httpx.HTTPError, ValidationError) as error:
                LOG.warning("band_setlists_failed", extra={"band": band.slug}, exc_info=True)
                done.failed.append(
                    escape(f"{band.slug}: {error or type(error).__name__}; kept what was saved.")
                )
                continue
            saved = fetched.saved
            done.table.add_row(
                band.slug,
                saved.band,
                str(len(saved.concerts)),
                str(fetched.changed),
                str(fetched.pages),
                str(stores.concerts.root / concerts_file(band.slug).filename),
            )
    return done


@dataclass
class _Fetched:
    table: Table = field(
        default_factory=lambda: _table(
            "Band", "Name", "Concerts", "New or edited", "Pages read", "Saved to"
        )
    )
    failed: list[str] = field(default_factory=list)


def _stores(settings: Settings, band: Band) -> Stores:
    return Stores(
        concerts=JsonStore(settings.concerts_dir),
        service=JsonStore(settings.setlists_dir / band.slug),
    )


def _table(*columns: str) -> Table:
    table = Table()
    for column in columns:
        table.add_column(column)
    return table


def _report(settings: Settings, bands: list[Band]) -> None:
    with psycopg.connect(settings.database_url.get_secret_value()) as conn:
        radio = RadioSongs(radio_songs(conn))
    missing = []
    for band in bands:
        saved = read_band_concerts(JsonStore(settings.concerts_dir), band.slug)
        if saved is None:
            missing.append(band.slug)
            continue
        found = report(band, saved, radio)
        console.print(_summary(found))
        console.print(_songs(found))
    for slug in missing:
        console.print(f"[red]{slug} has no saved concerts; run `on-air setlists {slug}`.[/red]")
    if missing:
        raise typer.Exit(1)


def _summary(found: SetlistReport) -> Table:
    table = Table(title=found.band, show_header=False)
    table.add_row("Concerts", str(found.concerts))
    table.add_row("With no songs listed", str(found.empty))
    table.add_row("Songs played, counted", str(found.performances))
    table.add_row("Played from tape, not counted", str(found.tapes))
    table.add_row("With no name, not counted", str(found.nameless))
    table.add_row("Different songs", str(len(found.songs)))
    table.add_row("Covers", str(sum(song.cover for song in found.songs)))
    for joined, count in sorted(found.by_join().items()):
        table.add_row(f"Joined: {joined}", str(count))
    table.add_row("Joined, but more than one recording matched", str(len(found.ambiguous)))
    table.add_row("Maybe several songs in one", ", ".join(s.title for s in found.medleys) or "none")
    return table


def _songs(found: SetlistReport) -> Table:
    table = _table("Song", "Artist", "Played", "Concerts", "Joined", "Radio recording")
    for song in found.songs:
        table.add_row(
            Text(song.title),
            Text(song.artist if song.cover else ""),
            str(song.performances),
            str(len(song.concerts)),
            song.match.joined.value,
            Text(_radio(song)),
        )
    return table


def _radio(song: LiveSong) -> str:
    match = song.match
    if match.song is None:
        return ""
    aired = f"{match.song.artist} - {match.song.title}, {match.song.plays} plays"
    return f"{aired} (+{match.passed_over} more)" if match.ambiguous else aired
