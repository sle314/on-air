import logging
from collections.abc import Callable
from pathlib import Path

from on_air.aggregation.plays import aggregate
from on_air.audio.schedule import ClipSchedule
from on_air.context import Context
from on_air.domain.models import (
    ClipResult,
    Episode,
    Model,
    ReferenceTrack,
    TrackPlay,
)
from on_air.evaluation.score import Evaluation, evaluate
from on_air.params import AnalysisParams
from on_air.recognition.clip_cache import ClipCache
from on_air.recognition.index_answers import (
    answered_by_dropped,
    answered_by_index,
    revoke_dropped,
)
from on_air.recognition.lookup import ClipLookup
from on_air.recognition.scan import scan
from on_air.runs import RunRecord
from on_air.services.failures import EPISODE_ERRORS
from on_air.services.learning import Scanned, learn
from on_air.sources.base import ReferenceUnavailableError, Source
from on_air.storage import (
    CLIPS,
    EPISODE,
    EVALUATION,
    PLAYS,
    RUN,
    JsonStore,
    UnreadableArtifactError,
    episode_dir,
)

LOG = logging.getLogger(__name__)

type Progress = Callable[[int, int], None]


class Analysis(Model):
    episode: Episode
    audio: Path
    clips: tuple[ClipResult, ...]
    plays: tuple[TrackPlay, ...]
    evaluation: Evaluation | None = None
    # Failed clips the audio file itself couldn't give: a fresh download may.
    undecodable_clips: int = 0

    @property
    def failed_clips(self) -> int:
        return sum(clip.failed for clip in self.clips)


async def analyze(
    context: Context, url: str, params: AnalysisParams, progress: Progress
) -> Analysis:
    source = context.sources.for_url(url)
    episode = await source.episode(url)
    # Looked up on its own, an episode has no show to date it by: keep the air date its show's
    # listing gave it.
    listed = _saved_episode(JsonStore(episode_dir(context.settings.runs_dir, episode)))
    if listed and listed.aired_on and not episode.aired_on:
        episode = episode.model_copy(update={"aired_on": listed.aired_on})
    return await analyze_episode(context, episode, params, progress)


async def analyze_episode(
    context: Context, episode: Episode, params: AnalysisParams, progress: Progress
) -> Analysis:
    """Takes the episode as listed for its show, so its air date carries into the results."""
    source = context.sources.for_url(episode.url)
    store = JsonStore(episode_dir(context.settings.runs_dir, episode))
    store.write(EPISODE, episode)
    audio = await source.audio(episode, context.settings.audio_dir)
    schedule = await ClipSchedule.for_audio(audio, episode.duration_s, params)
    recognized, undecodable = await _recognize(context, store, audio, schedule, progress)
    # The scan's own spot checks can drop a fingerprint that answered an earlier clip: ask those
    # clips again while the audio is here, not on the next backfill after a new download.
    if any(answered_by_dropped(clip, context.index) for clip in recognized):
        recognized, undecodable = await _recognize(context, store, audio, schedule, progress)
    clips = revoke_dropped(recognized, context.index)
    plays = aggregate(clips, params.aggregation)
    # Until the new run.json is written, the episode counts as not analysed, so a run cut
    # short here is never loaded as new plays under the old run.
    store.delete(RUN)
    store.write(PLAYS, plays)
    reference = await _reference(source, episode)
    evaluation = evaluate(reference, plays) if reference else None
    if evaluation:
        store.write(EVALUATION, evaluation)
    else:
        store.delete(EVALUATION)
    failed_at = tuple(clip.offset_s for clip in clips if clip.failed)
    record = RunRecord(
        params=params,
        clips=len(clips),
        failed=len(failed_at),
        from_index=answered_by_index(clips),
        failed_at=failed_at,
    )
    store.write(RUN, record)
    try:
        await learn(context.index, Scanned(episode, clips, plays, params.step_s), audio)
    except EPISODE_ERRORS:
        # Indexing only speeds up later scans; `on-air index` catches up on it.
        LOG.warning("index_learning_skipped", extra={"url": episode.url}, exc_info=True)
    return Analysis(
        episode=episode,
        audio=audio,
        clips=tuple(clips),
        plays=tuple(plays),
        evaluation=evaluation,
        undecodable_clips=undecodable,
    )


def _saved_episode(store: JsonStore) -> Episode | None:
    """A damaged episode.json is rewritten by the analysis, so it only loses its air date."""
    try:
        return store.read(EPISODE)
    except UnreadableArtifactError:
        LOG.warning("episode_unreadable", extra={"path": str(store.root)}, exc_info=True)
        return None


async def _reference(source: Source, episode: Episode) -> list[ReferenceTrack]:
    """A missing reference only skips the comparison; it must not discard a finished scan."""
    try:
        return await source.reference_tracklist(episode)
    except ReferenceUnavailableError:
        LOG.warning(
            "reference_tracklist_unavailable",
            extra={"episode": episode.external_id},
            exc_info=True,
        )
        return []


async def _recognize(
    context: Context, store: JsonStore, audio: Path, schedule: ClipSchedule, progress: Progress
) -> tuple[list[ClipResult], int]:
    """Resume from cached clip results, so an interrupted run never queries a clip twice.
    Only recognized clips are cached: failed ones are retried and skipped ones re-derived."""
    with ClipCache(store, _cached_clips(store)) as cache:
        # Saved without them, so the episode no longer counts as holding wrong answers.
        cache.discard(lambda clip: answered_by_dropped(clip, context.index))
        known = cache.of_length(schedule.clip_s)
        lookup = ClipLookup(audio, schedule.clip_s, context.recognizer, known)
        results: dict[float, ClipResult] = {}
        total, counted = len(schedule.offsets), known.keys() & set(schedule.offsets)
        progress(len(counted), total)
        async for clip in scan(schedule.offsets, schedule.stride, lookup):
            results[clip.offset_s] = clip
            if clip.offset_s not in counted:
                counted.add(clip.offset_s)
                progress(len(counted), total)
            cache.keep(clip)
    return [results[offset] for offset in schedule.offsets], lookup.undecodable


def _cached_clips(store: JsonStore) -> list[ClipResult]:
    """A damaged cache costs a rescan, not the episode."""
    return store.read_cache(CLIPS) or []
