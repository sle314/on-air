import logging
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path

from on_air.audio.download import downloaded
from on_air.audio.ffmpeg import decode_samples, extract_clip
from on_air.context import Context
from on_air.domain.models import ClipResult, ClipStatus, Episode, TrackPlay
from on_air.fingerprint.index import FingerprintIndex, IndexEntry
from on_air.params import AnalysisParams
from on_air.recognition.index_answers import from_index, revoke_dropped
from on_air.services.failures import EPISODE_ERRORS
from on_air.storage import (
    CLIPS,
    EPISODE,
    PLAYS,
    RUN,
    JsonStore,
    UnreadableArtifactError,
    run_dirs,
)

LOG = logging.getLogger(__name__)
_ROUNDING = 1e-6
_ONE_STEP = 1.01


@dataclass(frozen=True)
class Scanned:
    """An episode's scan as learning needs it: the clips at one length and step, and the
    plays built from them."""

    episode: Episode
    clips: Sequence[ClipResult]
    plays: Sequence[TrackPlay]
    step_s: float


async def learn(index: FingerprintIndex, scanned: Scanned, audio: Path) -> int:
    """Index each play the index did not already recognise: a new song, or a recording of a
    known one that sounds different enough that Shazam had to answer for it."""
    clips = revoke_dropped(scanned.clips, index)
    learned = 0
    for play in scanned.plays:
        # Checked play by play: a song played twice is learned from its first play only.
        if _learnable(index, scanned.episode, play, clips):
            learned += await _learn_play(index, scanned, play, clips, audio)
    return learned


async def _learn_play(
    index: FingerprintIndex,
    scanned: Scanned,
    play: TrackPlay,
    clips: Sequence[ClipResult],
    audio: Path,
) -> int:
    stretches = matched_stretches(play, clips, scanned.step_s)
    added, failed = 0, False
    for start_s, end_s in stretches:
        origin = origin_of(scanned.episode, start_s, play.track.key)
        entry = IndexEntry(track=play.track, origin=origin)
        try:
            samples = await decode_samples(await extract_clip(audio, start_s, end_s - start_s))
            added += index.add(entry, samples)
        except EPISODE_ERRORS:
            failed = True
            LOG.warning("index_stretch_skipped", extra={"origin": origin}, exc_info=True)
    if stretches and not added and not failed:
        # Its audio has nothing to fingerprint: settle it, so no later run downloads the
        # episode for it. Not after an error, nor with no stretches: those may pass.
        first = origin_of(scanned.episode, stretches[0][0], play.track.key)
        index.settle(first, play.track.key)
    return added


def matched_stretches(
    play: TrackPlay, clips: Sequence[ClipResult], step_s: float
) -> list[tuple[float, float]]:
    """The parts of a play where consecutive clips all matched its song. A play spans short
    gaps of unrecognised audio, which may be another song: those must not be learned as this
    one. A clip missing from the list is such a gap too: the cache keeps neither failed nor
    inferred clips, and cannot tell them apart."""
    stretches: list[tuple[float, float]] = []
    current: tuple[float, float] | None = None
    previous: float | None = None
    for clip in sorted(clips, key=lambda c: c.offset_s):
        if not play.covers(clip.offset_s):
            continue
        missing = previous is not None and clip.offset_s - previous > step_s * _ONE_STEP
        previous = clip.offset_s
        matches = _matches(clip, play)
        if current and (missing or not matches):
            stretches.append(current)
            current = None
        if matches:
            current = (current[0] if current else clip.offset_s, clip.end_s)
    return [*stretches, current] if current else stretches


@dataclass(frozen=True)
class Learned:
    recordings: int
    # Runs left out because their own files could not be read.
    unreadable: int
    # Episodes left out because their audio could not be fetched or decoded.
    unfetched: int


async def learn_from_runs(context: Context) -> Learned:
    """Index the songs of every analysed episode, fetching audio only where it is needed."""
    learned = unreadable = unfetched = 0
    for run_dir in run_dirs(context.settings.runs_dir, PLAYS):
        try:
            scanned = _read_scan(JsonStore(run_dir), context.settings.analysis)
        except UnreadableArtifactError:
            LOG.warning("index_run_unreadable", extra={"path": str(run_dir)}, exc_info=True)
            unreadable += 1
            continue
        if scanned and unlearned(context.index, scanned):
            try:
                learned += await _learn_episode(context, scanned)
            except EPISODE_ERRORS:
                url = scanned.episode.url
                LOG.warning("index_episode_skipped", extra={"url": url}, exc_info=True)
                unfetched += 1
    return Learned(recordings=learned, unreadable=unreadable, unfetched=unfetched)


def _read_scan(store: JsonStore, default: AnalysisParams) -> Scanned | None:
    """Only the clips of the run's own length and step, or the default ones for a run that
    saved none: the cache also keeps those of other runs."""
    episode = store.read(EPISODE)
    if episode is None:
        return None
    record = store.read(RUN)
    params = record.params if record else default
    clips = [
        clip
        for clip in store.read_cache(CLIPS) or []
        if clip.length_s == params.clip_s and _on_step(clip.offset_s, params.step_s)
    ]
    return Scanned(episode, clips, store.read(PLAYS) or [], params.step_s)


def _on_step(offset_s: float, step_s: float) -> bool:
    steps = offset_s / step_s
    return abs(steps - round(steps)) < _ROUNDING


async def _learn_episode(context: Context, scanned: Scanned) -> int:
    """Deletes the audio afterwards only if it was downloaded for this."""
    audio_dir = context.settings.audio_dir
    kept = set(audio_dir.rglob("*"))
    source = context.sources.for_url(scanned.episode.url)
    audio = await source.audio(scanned.episode, audio_dir)
    try:
        return await learn(context.index, scanned, audio)
    finally:
        if downloaded(audio, audio_dir) and audio not in kept:
            audio.unlink(missing_ok=True)


def origin_of(episode: Episode, start_s: float, key: str) -> str:
    return f"{_episode_ref(episode)}@{start_s:g}#{key}"


def unlearned(index: FingerprintIndex, scanned: Scanned) -> list[TrackPlay]:
    clips = revoke_dropped(scanned.clips, index)
    return [
        play
        for play in scanned.plays
        if _learnable(index, scanned.episode, play, clips)
        # Nothing to fingerprint until the episode is analysed again, so no download for it.
        and matched_stretches(play, clips, scanned.step_s)
    ]


def _learnable(
    index: FingerprintIndex, episode: Episode, play: TrackPlay, clips: Sequence[ClipResult]
) -> bool:
    return not _indexed_from(index, episode, play) and not _known_recording(index, play, clips)


def _episode_ref(episode: Episode) -> str:
    return f"{episode.source}:{episode.external_id}"


def _indexed_from(index: FingerprintIndex, episode: Episode, play: TrackPlay) -> bool:
    """A rerun with other settings can start the same play at another clip, so the start
    alone does not tell whether this episode's recording of the song is indexed."""
    prefix = f"{_episode_ref(episode)}@"
    return any(origin.startswith(prefix) for origin in index.tried_origins_of(play.track.key))


def _known_recording(index: FingerprintIndex, play: TrackPlay, clips: Sequence[ClipResult]) -> bool:
    """The index answered every clip of this play it was asked about, and still holds the
    song. If Shazam had to answer any, the index knows this recording only in part; and a
    rebuilt or damaged index may no longer hold the song at all."""
    asked = [
        clip
        for clip in clips
        if clip.status is ClipStatus.RECOGNIZED
        and _matches(clip, play)
        and play.covers(clip.offset_s)
    ]
    return (
        index.holds(play.track.key)
        and bool(asked)
        and all(from_index(clip.match) for clip in asked)
    )


def _matches(clip: ClipResult, play: TrackPlay) -> bool:
    return clip.track is not None and clip.track.key == play.track.key
