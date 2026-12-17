import logging
from collections.abc import Sequence
from typing import Protocol

from audio_scraper.audio.download import downloaded
from audio_scraper.context import Context
from audio_scraper.domain.models import Episode, Model
from audio_scraper.params import AnalysisParams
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


def pending(context: Context, episodes: Sequence[Episode], params: AnalysisParams) -> list[Episode]:
    def needs_analysis(episode: Episode) -> bool:
        try:
            store = JsonStore(episode_dir(context.settings.runs_dir, episode))
        except UnsafeEpisodeIdError:
            LOG.warning("episode_id_unsafe", extra={"url": episode.url}, exc_info=True)
            return False
        try:
            record = store.read(RUN)
        except UnreadableArtifactError:
            LOG.warning("run_unreadable", extra={"path": str(store.root)}, exc_info=True)
            return True
        return record is None or not record.completes(params)

    return [episode for episode in newest_first(episodes) if needs_analysis(episode)]


async def backfill(
    context: Context,
    episodes: Sequence[Episode],
    options: BackfillOptions,
    progress: BackfillProgress,
) -> list[Analysis]:
    todo = pending(context, episodes, options.params)[: options.limit]
    finished = []
    for index, episode in enumerate(todo, start=1):
        progress.episode(episode, index, len(todo))
        try:
            result = await analyze_episode(context, episode, options.params, progress.clips)
        except EPISODE_ERRORS:
            LOG.warning("backfill_episode_skipped", extra={"url": episode.url}, exc_info=True)
            continue
        save_report(context.settings.runs_dir, result)
        if _disposable(context, result, options):
            result.audio.unlink(missing_ok=True)
        finished.append(result)
    return finished
