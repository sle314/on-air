import logging
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from typing import Protocol

from pydantic import TypeAdapter

from on_air.audio.download import downloaded
from on_air.context import Context
from on_air.domain.models import Episode, Model
from on_air.locks import file_lock
from on_air.params import AnalysisParams
from on_air.recognition.base import RecognizerUnavailableError
from on_air.recognition.index_answers import answered_by_dropped
from on_air.services.analyze import Analysis, analyze_episode
from on_air.services.failures import EPISODE_ERRORS
from on_air.services.report import save_report
from on_air.storage import (
    CLIPS,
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


class FailureLog:
    """Failed tries per episode URL. Each change is merged into the saved file under a lock,
    so backfills running at once keep each other's counts."""

    def __init__(self, store: JsonStore) -> None:
        self._store = store

    def read(self) -> dict[str, FailedTries]:
        return self._store.read_cache(FAILURES) or {}

    def failed(self, url: str, reason: str) -> None:
        def tried_again(before: FailedTries | None) -> FailedTries:
            return FailedTries(tries=before.tries + 1 if before else 1, reason=reason)

        self._change(url, tried_again)

    def succeeded(self, url: str) -> None:
        self._change(url, lambda _: None)

    def _change(self, url: str, change: Callable[[FailedTries | None], FailedTries | None]) -> None:
        with file_lock(self._store.root / f"{FAILURES.filename}.lock"):
            failed = self.read()
            before = failed.get(url)
            after = change(before)
            if after == before:
                return
            if after is None:
                del failed[url]
            else:
                failed[url] = after
            self._store.write(FAILURES, failed)


class BackfillOptions(Model):
    params: AnalysisParams
    limit: int | None = None
    keep_audio: bool = False
    retry_given_up: bool = False


class BackfillProgress(Protocol):
    def episode(self, episode: Episode, index: int, total: int) -> None: ...

    def clips(self, done: int, total: int) -> None: ...


def _disposable(context: Context, result: Analysis, options: BackfillOptions) -> bool:
    """Kept while clips failed, for the next run to retry; unless the file itself is damaged,
    when the next run is better off downloading it again."""
    ours = downloaded(result.audio, context.settings.audio_dir)
    retried_from_it = result.failed_clips > 0 and result.undecodable_clips == 0
    return ours and not retried_from_it and not options.keep_audio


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
        if _needs_analysis(store, params) or _holds_dropped_answers(store, context):
            todo.append(episode)
    return todo, unsafe


def _needs_analysis(store: JsonStore, params: AnalysisParams) -> bool:
    try:
        record = store.read(RUN)
    except UnreadableArtifactError:
        LOG.warning("run_unreadable", extra={"path": str(store.root)}, exc_info=True)
        return True
    return record is None or not record.completes(params)


def _holds_dropped_answers(store: JsonStore, context: Context) -> bool:
    """Its plays still rest on answers the index has since dropped as wrong; analysing it
    again asks only those clips anew."""
    return any(answered_by_dropped(clip, context.index) for clip in store.read_cache(CLIPS) or [])


async def backfill(
    context: Context,
    episodes: Sequence[Episode],
    options: BackfillOptions,
    progress: BackfillProgress,
) -> Backfilled:
    """Analyses what is pending; an episode that fails is skipped, one that failed too often
    is given up on, and a recognizer that keeps failing stops the run with what finished
    kept."""
    failures = FailureLog(JsonStore(context.settings.data_dir))
    failed = failures.read()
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
            failures.failed(episode.url, reason)
            continue
        except RecognizerUnavailableError as error:
            done.outage = error
            break
        save_report(context.settings.runs_dir, result)
        if _disposable(context, result, options):
            result.audio.unlink(missing_ok=True)
        done.finished.append(result)
        failures.succeeded(episode.url)
    return done
