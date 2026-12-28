from datetime import UTC, datetime
from typing import Annotated

import typer
from rich.table import Table

from on_air.cli.runtime import console, run
from on_air.config import Settings
from on_air.domain.models import Episode
from on_air.domain.shows import Show
from on_air.services.episodes import listed_episodes, missing_air_dates
from on_air.storage import EPISODES, JsonStore


def episodes_command(
    slug: Annotated[str, typer.Argument(help="Show file name in shows/")],
    *,
    full: Annotated[
        bool, typer.Option(help="List every episode again, for renamed or deleted ones")
    ] = False,
) -> None:
    """List every episode of a show and the weeks that have none."""
    settings = Settings()
    show = Show.load(settings.show_file(slug))
    listing = JsonStore(settings.listings_dir / show.slug)
    found = run(
        settings,
        lambda c: listed_episodes(
            c, show, listing, today=datetime.now(UTC).date(), refresh=True, full=full
        ),
    )
    console.print(_summary(show, found))
    console.print(f"Saved to {listing.root / EPISODES.filename}")


def _summary(show: Show, found: list[Episode]) -> Table:
    table = Table(title=show.name, show_header=False)
    table.add_row("Episodes", str(len(found)))
    if found:
        table.add_row("First", str(found[0].aired_on))
        table.add_row("Latest", str(found[-1].aired_on))
    missing = missing_air_dates(show, found)
    table.add_row("Missing weeks", ", ".join(map(str, missing)) or "none")
    return table
