from pathlib import Path
from typing import Annotated

import typer
from rich.table import Table

from audio_scraper.catalog.credits import recording_key
from audio_scraper.cli.runtime import console, run
from audio_scraper.config import Settings
from audio_scraper.context import Context
from audio_scraper.domain.models import TrackPlay
from audio_scraper.domain.text import format_clock
from audio_scraper.http import create_client
from audio_scraper.recognition.acrcloud import ACRCloudRecognizer, RequestBudget
from audio_scraper.services.compare import Comparison, NotAnalysedError, compare_episode
from audio_scraper.throttle import Throttle


def compare(
    urls: Annotated[list[str], typer.Argument(help="Links of episodes already analysed")],
    *,
    gaps: Annotated[
        bool, typer.Option(help="Ask only about clips no song Shazam found covers.")
    ] = False,
) -> None:
    """Ask ACRCloud about episodes Shazam has analysed, and show what each found. Needs an
    ACRCloud project in .env; never sends more requests than ACRCLOUD_BUDGET in all."""
    settings = Settings()
    credentials = settings.acrcloud
    if credentials is None:
        console.print("Set AUDIO_SCRAPER_ACRCLOUD__HOST, __ACCESS_KEY and __SECRET in .env.")
        raise typer.Exit(1)
    budget = RequestBudget(
        settings.compare_dir / "acrcloud-requests.json", settings.acrcloud_budget
    )

    async def work(context: Context) -> list[Comparison]:
        async with create_client() as http:
            recognizer = ACRCloudRecognizer(
                http, credentials, Throttle(settings.acrcloud_interval_s), budget
            )
            results = []
            for url in urls:
                source = context.sources.for_url(url)
                episode = await source.episode(url)
                try:
                    results.append(
                        await compare_episode(context, episode, recognizer, gaps_only=gaps)
                    )
                except NotAnalysedError as error:
                    console.print(f"[red]{error}[/red]")
            return results

    for comparison in run(settings, work):
        console.print(_table(comparison))
    console.print(f"ACRCloud requests sent so far: {budget.used} of {budget.limit}.")
    console.print(f"Answers are kept in {Path(settings.compare_dir) / 'acrcloud'}.")


def _table(comparison: Comparison) -> Table:
    ours = _by_recording(comparison.ours)
    theirs = _by_recording(comparison.theirs)
    where = "in Shazam's gaps" if comparison.gaps_only else "in every clip"
    table = Table(
        title=f"{comparison.episode.title}: asked ACRCloud {where}, {comparison.asked} new requests"
    )
    for column in ("At", "Song", "Shazam", "ACRCloud"):
        table.add_column(column)
    rows = []
    for key in ours.keys() | theirs.keys():
        play = ours.get(key) or theirs[key]
        rows.append(
            (
                play.start_s,
                f"{play.track.artist} - {play.track.title}",
                "yes" if key in ours else "",
                "yes" if key in theirs else "",
            )
        )
    for start_s, song, shazam, acrcloud in sorted(rows):
        table.add_row(format_clock(start_s), song, shazam, acrcloud)
    return table


def _by_recording(plays: tuple[TrackPlay, ...]) -> dict[str, TrackPlay]:
    found: dict[str, TrackPlay] = {}
    for play in plays:
        found.setdefault(recording_key(play.track), play)
    return found
