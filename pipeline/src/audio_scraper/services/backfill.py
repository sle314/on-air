import logging
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Protocol

from pydantic import TypeAdapter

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
    Artifact,
    JsonStore,
    UnreadableArtifactError,
    UnsafeEpisodeIdError,
    episode_dir,
)

LOG = logging.getLogger(__name__)

# An episode that keeps failing, say a deleted upload, is left alone after this many tries,
# so it neither fails every backfill nor is downloaded again each time.
GIVE_UP_AFTER = 3


class FailedTries(Model):
    tries: int
    reason: str


FAILURES = Artifact("backfill-failures.json", TypeAdapter(dict[str, FailedTries]))


class BackfillOptions(Model):
    params: AnalysisParams
    limit: int | None = None
    keep_audio: bool = False
    retry_given_up: bool = False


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
    # Not tried this time: failed too often before, or no safe folder to save them in.
    given_up: list[SkippedEpisode] = field(default_factory=list)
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
    """Analyses what is pending; an episode that fails is skipped, one that failed too often
    is given up on, and a recognizer that keeps failing stops the run with what finished
    kept."""
    store = JsonStore(context.settings.data_dir)
    failed = store.read_cache(FAILURES) or {}
    pending_now, unsafe = pending(context, episodes, options.params)
    done = Backfilled(given_up=unsafe)
    todo: list[Episode] = []
    for episode in pending_now:
        tries = failed.get(episode.url)
        if tries and tries.tries >= GIVE_UP_AFTER and not options.retry_given_up:
            done.given_up.append(SkippedEpisode(episode, tries.reason))
        else:
            todo.append(episode)
    todo = todo[: options.limit]
    for index, episode in enumerate(todo, start=1):
        progress.episode(episode, index, len(todo))
        try:
            result = await analyze_episode(context, episode, options.params, progress.clips)
        except EPISODE_ERRORS as error:
            LOG.warning("backfill_episode_skipped", extra={"url": episode.url}, exc_info=True)
            reason = str(error) or type(error).__name__
            done.skipped.append(SkippedEpisode(episode, reason))
            before = failed.get(episode.url)
            failed[episode.url] = FailedTries(
                tries=before.tries + 1 if before else 1, reason=reason
            )
            store.write(FAILURES, failed)
            continue
        except RecognizerUnavailableError as error:
            done.outage = error
            break
        save_report(context.settings.runs_dir, result)
        if _disposable(context, result, options):
            result.audio.unlink(missing_ok=True)
        done.finished.append(result)
        if failed.pop(episode.url, None):
            store.write(FAILURES, failed)
    return done
