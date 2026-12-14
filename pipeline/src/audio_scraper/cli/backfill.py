from typing import Annotated

import typer
from rich.progress import Progress
from rich.table import Table

from audio_scraper.cli.runtime import console, run
from audio_scraper.config import Settings
from audio_scraper.context import Context
from audio_scraper.domain.models import Episode
from audio_scraper.domain.shows import Show
from audio_scraper.services.analyze import Analysis
from audio_scraper.services.backfill import BackfillOptions
from audio_scraper.services.backfill import backfill as backfill_show
from audio_scraper.services.episodes import listed_episodes
from audio_scraper.storage import JsonStore


def backfill(
    slug: Annotated[str, typer.Argument(help="Show file name in shows/")],
    *,
    limit: Annotated[int | None, typer.Option(min=1, help="Analyse at most this many")] = None,
    keep_audio: Annotated[bool, typer.Option(help="Keep each episode's audio")] = False,
    refresh: Annotated[bool, typer.Option(help="Fetch the episode list again")] = False,
) -> None:
    """Analyse a show's episodes from the newest to the oldest, skipping finished ones."""
    settings = Settings()
    show = Show.load(settings.show_file(slug))
    listing = JsonStore(settings.listings_dir / show.slug)
    options = BackfillOptions(params=settings.analysis, limit=limit, keep_audio=keep_audio)
    with Progress(console=console, transient=True) as bar:

        async def work(context: Context) -> list[Analysis]:
            episodes = await listed_episodes(context, show, listing, refresh=refresh)
            return await backfill_show(context, episodes, options, _Bars(bar))

        results = run(settings, work)
    console.print(_summary(show, results))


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
        failed = sum(clip.failed for clip in result.clips)
        table.add_row(str(result.episode.aired_on), str(len(result.plays)), str(failed))
    return table
