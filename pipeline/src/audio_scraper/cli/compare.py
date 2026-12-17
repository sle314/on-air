import logging
from dataclasses import dataclass, field
from typing import Annotated

import typer
from rich.markup import escape
from rich.table import Table

from audio_scraper.catalog.credits import recording_key
from audio_scraper.cli.runtime import console, outage_message, run
from audio_scraper.config import Settings
from audio_scraper.context import Context
from audio_scraper.domain.models import TrackPlay
from audio_scraper.domain.text import format_clock
from audio_scraper.http import create_client
from audio_scraper.recognition.acrcloud import ACRCloudRecognizer, BudgetSpentError, RequestBudget
from audio_scraper.recognition.base import RecognizerUnavailableError
from audio_scraper.services.compare import Comparison, NotAnalysedError, compare_episode
from audio_scraper.services.failures import EPISODE_ERRORS
from audio_scraper.storage import JsonStore, UnreadableArtifactError
from audio_scraper.throttle import Throttle

LOG = logging.getLogger(__name__)


def compare_command(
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
    budget = RequestBudget(JsonStore(settings.compare_dir), settings.acrcloud_budget)

    async def work(context: Context) -> _Compared:
        async with create_client() as http:
            recognizer = ACRCloudRecognizer(
                http, credentials, Throttle(settings.acrcloud_interval_s), budget
            )
            done = _Compared()
            for index, url in enumerate(urls):
                try:
                    source = context.sources.for_url(url)
                    episode = await source.episode(url)
                    done.comparisons.append(
                        await compare_episode(context, episode, recognizer, gaps_only=gaps)
                    )
                except NotAnalysedError as error:
                    done.skip(escape(str(error)))
                except (*EPISODE_ERRORS, UnreadableArtifactError) as error:
                    LOG.warning("compare_episode_skipped", extra={"url": url}, exc_info=True)
                    done.skip(escape(f"Skipped {url}: {error or type(error).__name__}"))
                except RecognizerUnavailableError as error:
                    done.stop(_stopped_message(error, budget), unfinished=len(urls) - index)
                    break
            return done

    done = run(settings, work)
    for comparison in done.comparisons:
        console.print(_table(comparison))
    console.print(f"ACRCloud requests sent so far: {budget.used} of {budget.limit}.")
    console.print(f"Answers are kept in {settings.compare_dir / 'acrcloud'}.")
    for message in done.messages:
        console.print(f"[red]{message}[/red]")
    if done.skipped:
        console.print(f"[red]Skipped {done.skipped} of {len(urls)} episodes.[/red]")
        raise typer.Exit(1)


@dataclass
class _Compared:
    comparisons: list[Comparison] = field(default_factory=list)
    messages: list[str] = field(default_factory=list)
    skipped: int = 0

    def skip(self, message: str) -> None:
        self.messages.append(message)
        self.skipped += 1

    def stop(self, message: str, *, unfinished: int) -> None:
        self.messages.append(message)
        self.skipped += unfinished


def _stopped_message(error: RecognizerUnavailableError, budget: RequestBudget) -> str:
    if isinstance(error, BudgetSpentError):
        return (
            f"Stopped: all {budget.limit} ACRCloud requests allowed have been sent, so running"
            " again won't help; AUDIO_SCRAPER_ACRCLOUD_BUDGET sets the limit."
        )
    return escape(outage_message(error))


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
