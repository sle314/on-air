from collections.abc import Sequence
from operator import attrgetter

from audio_scraper.aggregation.plays import aggregate
from audio_scraper.audio.ffmpeg import probe_duration
from audio_scraper.audio.schedule import ClipSchedule
from audio_scraper.context import Context
from audio_scraper.domain.models import ClipResult, ClipStatus, Episode, Model, TrackPlay
from audio_scraper.recognition.base import Recognizer
from audio_scraper.recognition.lookup import ClipLookup
from audio_scraper.recognition.scan import scan
from audio_scraper.storage import CLIPS, PLAYS, RUN, JsonStore, episode_dir


class NotAnalysedError(LookupError):
    def __init__(self, episode: Episode) -> None:
        super().__init__(f"{episode.title} hasn't been analysed yet; analyse it first.")


class Comparison(Model):
    episode: Episode
    ours: tuple[TrackPlay, ...]
    theirs: tuple[TrackPlay, ...]
    """What the other recognizer found where it was asked; in the gaps only, its matches
    are kept even when a single clip found them."""
    asked: int
    gaps_only: bool


async def compare_episode(
    context: Context, episode: Episode, recognizer: Recognizer, *, gaps_only: bool
) -> Comparison:
    """Asks another recognizer about an analysed episode's clips, the same way the analysis
    asked Shazam, or only about the clips no song Shazam found covers. Its answers are kept
    under data/compare/, so a clip is never asked about twice."""
    settings = context.settings
    analysed = JsonStore(episode_dir(settings.runs_dir, episode))
    record = analysed.read(RUN)
    if record is None:
        raise NotAnalysedError(episode)
    ours = analysed.read(PLAYS) or []
    params = record.params
    source = context.sources.for_url(episode.url)
    audio = await source.audio(episode, settings.audio_dir)
    duration_s = await probe_duration(audio) or episode.duration_s
    schedule = ClipSchedule.spanning(duration_s, params.step_s, params.clip_s, params.stride)
    offsets = [o for o in schedule.offsets if not gaps_only or not _covered(o, params.clip_s, ours)]
    store = JsonStore(episode_dir(settings.compare_dir / recognizer.name, episode))
    stored = {(clip.offset_s, clip.length_s): clip for clip in store.read(CLIPS) or []}
    cached = {offset: clip for (offset, length), clip in stored.items() if length == params.clip_s}
    lookup = ClipLookup(audio, params.clip_s, recognizer, cached)
    asked = 0
    found: list[ClipResult] = []
    async for clip in scan(offsets, 1 if gaps_only else params.stride, lookup):
        found.append(clip)
        if clip.offset_s not in cached and clip.status is ClipStatus.RECOGNIZED:
            asked += 1
            cached[clip.offset_s] = stored[clip.offset_s, clip.length_s] = clip
            store.write(CLIPS, sorted(stored.values(), key=attrgetter("offset_s", "length_s")))
    aggregation = params.aggregation
    if gaps_only:
        aggregation = aggregation.model_copy(update={"min_hits": 1})
    theirs = aggregate(found, aggregation)
    store.write(PLAYS, theirs)
    return Comparison(
        episode=episode, ours=tuple(ours), theirs=tuple(theirs), asked=asked, gaps_only=gaps_only
    )


def _covered(offset_s: float, clip_s: float, plays: Sequence[TrackPlay]) -> bool:
    middle = offset_s + clip_s / 2
    return any(play.start_s <= middle <= play.end_s for play in plays)
