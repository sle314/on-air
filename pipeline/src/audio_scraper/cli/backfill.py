from typing import Annotated

import typer
from rich.markup import escape
from rich.progress import Progress
from rich.table import Table

from audio_scraper.cli.index import catch_up_index
from audio_scraper.cli.runtime import console, outage_message, run
from audio_scraper.config import Settings
from audio_scraper.context import Context
from audio_scraper.domain.models import Episode
from audio_scraper.domain.shows import Show
from audio_scraper.services.analyze import Analysis
from audio_scraper.services.backfill import (
    GIVE_UP_AFTER,
    Backfilled,
    BackfillOptions,
    SkippedEpisode,
)
from audio_scraper.services.backfill import backfill as backfill_show
from audio_scraper.services.episodes import listed_episodes
from audio_scraper.storage import JsonStore


def backfill_command(
    slug: Annotated[str, typer.Argument(help="Show file name in shows/")],
    *,
    limit: Annotated[int | None, typer.Option(min=1, help="Analyse at most this many")] = None,
    keep_audio: Annotated[bool, typer.Option(help="Keep each episode's audio")] = False,
    refresh: Annotated[bool, typer.Option(help="Fetch the episode list again")] = False,
    retry_given_up: Annotated[
        bool, typer.Option(help=f"Try again episodes that failed {GIVE_UP_AFTER} times")
    ] = False,
    catch_up: Annotated[
        bool,
        typer.Option(
            "--catch-up-index/--no-catch-up-index",
            help="Then fingerprint the songs of earlier episodes not yet in the index;"
            " left out with --limit, which asks for a short run",
        ),
    ] = True,
) -> None:
    """Analyse a show's episodes from the newest to the oldest, skipping finished ones."""
    settings = Settings()
    show = Show.load(settings.show_file(slug))
    listing = JsonStore(settings.listings_dir / show.slug)
    options = BackfillOptions(
        params=settings.analysis,
        limit=limit,
        keep_audio=keep_audio,
        retry_given_up=retry_given_up,
    )
    with Progress(console=console, transient=True) as bar:

        async def work(context: Context) -> Backfilled:
            episodes = await listed_episodes(context, show, listing, refresh=refresh)
            return await backfill_show(context, episodes, options, _Bars(bar))

        done = run(settings, work)
    console.print(_summary(show, done.finished))
    if done.given_up:
        console.print(
            f"Not tried: {len(done.given_up)} episodes that failed {GIVE_UP_AFTER} times or"
            " have no safe folder; --retry-given-up tries the failed ones again."
        )
        _list(done.given_up)
    if done.skipped:
        console.print(f"[red]Skipped {len(done.skipped)} episodes:[/red]")
        _list(done.skipped)
    if done.outage:
        console.print(f"[red]{escape(outage_message(done.outage))}[/red]")
    # After the new episodes, so they never wait on the hours a first catch-up can take.
    indexed = catch_up_index(settings) if catch_up and limit is None and not done.outage else True
    if done.skipped or done.outage or not indexed:
        raise typer.Exit(1)


def _list(episodes: list[SkippedEpisode]) -> None:
    for skipped in episodes:
        aired = skipped.episode.aired_on or skipped.episode.published_at.date()
        console.print(escape(f"  {aired} {skipped.episode.title}: {skipped.reason}"))


class _Bars:
    def __init__(self, bar: Progress) -> None:
        self._bar = bar
        self._episodes = bar.add_task("Episodes")
        self._clips = bar.add_task("Clips")

    def episode(self, episode: Episode, index: int, total: int) -> None:
        label = f"Episode {index}/{total}: {episode.aired_on}"
        self._bar.update(self._episodes, completed=index - 1, total=total, description=label)

    def clips(self, done: int, total: int) -> None:
        self._bar.update(self._clips, completed=done, total=total)


def _summary(show: Show, results: list[Analysis]) -> Table:
    table = Table(title=f"{show.name}: {len(results)} episodes analysed")
    for column in ("Aired", "Songs", "Failed clips"):
        table.add_column(column)
    for result in results:
        table.add_row(
            str(result.episode.aired_on), str(len(result.plays)), str(result.failed_clips)
        )
    return table
