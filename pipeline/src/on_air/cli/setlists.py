import asyncio
import logging
from dataclasses import dataclass, field
from typing import Annotated

import httpx
import typer
from pydantic import ValidationError
from rich.markup import escape
from rich.table import Table

from on_air.cli.runtime import configure_logging, console
from on_air.config import Settings
from on_air.domain.bands import Band
from on_air.setlists.answers import Setlist
from on_air.setlists.budget import BudgetSpentError, DailyBudget
from on_air.setlists.client import SetlistFm, create_setlistfm_client
from on_air.setlists.fetch import SETLISTS, IncompleteFetchError, fetch_band
from on_air.storage import JsonStore
from on_air.throttle import SharedPace, Throttle

LOG = logging.getLogger(__name__)


def setlists_command(
    slug: Annotated[
        str | None, typer.Argument(help="Band file name in bands/; every band when left out")
    ] = None,
) -> None:
    """Fetch every setlist of the bands in bands/ from setlist.fm. Needs a setlist.fm API key
    in .env; never sends more than SETLISTFM_DAILY_BUDGET requests in any 24 hours."""
    settings = Settings()
    api_key = settings.setlistfm_api_key
    if api_key is None:
        console.print("Set AUDIO_SCRAPER_SETLISTFM_API_KEY in .env.")
        raise typer.Exit(1)
    paths = [settings.band_file(slug)] if slug else sorted(settings.bands_dir.glob("*.toml"))
    bands = [Band.load(path) for path in paths]
    budget = DailyBudget(JsonStore(settings.setlists_dir), settings.setlistfm_daily_budget)
    configure_logging()

    async def work() -> _Fetched:
        throttle = Throttle(
            settings.setlistfm_interval_s, shared=SharedPace(settings.pace_dir / "setlistfm")
        )
        done = _Fetched()
        async with create_setlistfm_client(api_key.get_secret_value(), budget) as http:
            service = SetlistFm(http, throttle)
            for band in bands:
                store = JsonStore(settings.setlists_dir / band.slug)
                try:
                    fetched = await fetch_band(service, band, store)
                except BudgetSpentError as error:
                    done.failed.append(f"Stopped at {band.slug}: {error}; run again tomorrow.")
                    break
                except (IncompleteFetchError, httpx.HTTPError, ValidationError) as error:
                    LOG.warning("band_setlists_failed", extra={"band": band.slug}, exc_info=True)
                    done.failed.append(
                        escape(
                            f"{band.slug}: {error or type(error).__name__}; kept what was saved."
                        )
                    )
                    continue
                artist = (
                    Setlist.model_validate(fetched.setlists[0]).artist.name
                    if fetched.setlists
                    else ""
                )
                done.table.add_row(
                    band.slug,
                    artist,
                    str(len(fetched.setlists)),
                    str(store.root / SETLISTS.filename),
                )
        return done

    done = asyncio.run(work())
    console.print(done.table)
    console.print(f"setlist.fm requests in the last 24 hours: {budget.used} of {budget.limit}.")
    for message in done.failed:
        console.print(f"[red]{message}[/red]")
    if done.failed:
        raise typer.Exit(1)


@dataclass
class _Fetched:
    table: Table = field(
        default_factory=lambda: _table("Band", "setlist.fm name", "Setlists", "Saved to")
    )
    failed: list[str] = field(default_factory=list)


def _table(*columns: str) -> Table:
    table = Table()
    for column in columns:
        table.add_column(column)
    return table
