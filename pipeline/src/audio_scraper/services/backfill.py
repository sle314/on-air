import logging
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Protocol

from audio_scraper.audio.download import downloaded
from audio_scraper.context import Context
from audio_scraper.domain.models import Episode, Model
from audio_scraper.params import AnalysisParams
from audio_scraper.recognition.base import RecognizerUnavailableError
from audio_scraper.services.analyze import Analysis, analyze_episode
from audio_scraper.services.failures import EPISODE_ERRORS
from audio_scraper.services.report import save_report
from audio_scraper.storage import (
    RUN,
    JsonStore,
    UnreadableArtifactError,
    UnsafeEpisodeIdError,
    episode_dir,
)

LOG = logging.getLogger(__name__)


class BackfillOptions(Model):
    params: AnalysisParams
    limit: int | None = None
    keep_audio: bool = False


class BackfillProgress(Protocol):
    def episode(self, episode: Episode, index: int, total: int) -> None: ...

    def clips(self, done: int, total: int) -> None: ...


def _disposable(context: Context, result: Analysis, options: BackfillOptions) -> bool:
    ours = downloaded(result.audio, context.settings.audio_dir)
    return ours and result.failed_clips == 0 and not options.keep_audio


def newest_first(episodes: Sequence[Episode]) -> list[Episode]:
    """Newest first, so a show's statistics are useful long before its archive is done."""
    return sorted(episodes, key=lambda e: e.aired_on or e.published_at.date(), reverse=True)


@dataclass(frozen=True, slots=True)
class SkippedEpisode:
    episode: Episode
    reason: str


@dataclass
class Backfilled:
    finished: list[Analysis] = field(default_factory=list)
    skipped: list[SkippedEpisode] = field(default_factory=list)
    # The recognizer that stopped the run before every episode was done, if one did.
    outage: RecognizerUnavailableError | None = None


def pending(
    context: Context, episodes: Sequence[Episode], params: AnalysisParams
) -> tuple[list[Episode], list[SkippedEpisode]]:
    """The episodes still to analyse, newest first, and those whose id names no safe folder."""
    todo: list[Episode] = []
    unsafe: list[SkippedEpisode] = []
    for episode in newest_first(episodes):
        try:
            store = JsonStore(episode_dir(context.settings.runs_dir, episode))
        except UnsafeEpisodeIdError:
            LOG.warning("episode_id_unsafe", extra={"url": episode.url}, exc_info=True)
            unsafe.append(SkippedEpisode(episode, "its id names no safe folder to save it in"))
            continue
        if _needs_analysis(store, params):
            todo.append(episode)
    return todo, unsafe


def _needs_analysis(store: JsonStore, params: AnalysisParams) -> bool:
    try:
        record = store.read(RUN)
    except UnreadableArtifactError:
        LOG.warning("run_unreadable", extra={"path": str(store.root)}, exc_info=True)
        return True
    return record is None or not record.completes(params)


async def backfill(
    context: Context,
    episodes: Sequence[Episode],
    options: BackfillOptions,
    progress: BackfillProgress,
) -> Backfilled:
    """Analyses what is pending; an episode that fails is skipped, and a recognizer that
    keeps failing stops the run with what finished kept."""
    todo, unsafe = pending(context, episodes, options.params)
    todo = todo[: options.limit]
    done = Backfilled(skipped=unsafe)
    for index, episode in enumerate(todo, start=1):
        progress.episode(episode, index, len(todo))
        try:
            result = await analyze_episode(context, episode, options.params, progress.clips)
        except EPISODE_ERRORS as error:
            LOG.warning("backfill_episode_skipped", extra={"url": episode.url}, exc_info=True)
            done.skipped.append(SkippedEpisode(episode, str(error) or type(error).__name__))
            continue
        except RecognizerUnavailableError as error:
            done.outage = error
            break
        save_report(context.settings.runs_dir, result)
        if _disposable(context, result, options):
            result.audio.unlink(missing_ok=True)
        done.finished.append(result)
    return done
