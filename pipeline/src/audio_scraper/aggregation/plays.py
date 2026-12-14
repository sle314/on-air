from collections import Counter, defaultdict
from collections.abc import Iterable, Sequence
from operator import attrgetter

from audio_scraper.domain.models import ClipResult, ClipStatus, Track, TrackPlay
from audio_scraper.params import AggregationParams

type Cluster = list[tuple[int, ClipResult]]


def aggregate(clips: Sequence[ClipResult], params: AggregationParams) -> list[TrackPlay]:
    """Each track's matches become plays on their own, so a false match of another track
    never splits a play; plays may overlap where two songs cross-fade."""
    tracks: dict[str, Track] = {}
    matches: defaultdict[str, Cluster] = defaultdict(list)
    for index, clip in enumerate(clips):
        if clip.track:
            tracks[clip.track.key] = clip.track
            matches[clip.track.key].append((index, clip))
    plays = [
        _to_play(tracks[key], cluster)
        for key, found in matches.items()
        for cluster in _clusters(clips, found, params)
        if _is_play(clips, cluster, params)
    ]
    return sorted(plays, key=attrgetter("start_s", "end_s"))


def _clusters(
    clips: Sequence[ClipResult], found: Cluster, params: AggregationParams
) -> list[Cluster]:
    clusters: list[Cluster] = []
    for index, clip in found:
        if not clusters or _breaks(clips, clusters[-1][-1][0], index, params):
            clusters.append([])
        clusters[-1].append((index, clip))
    return clusters


def _breaks(clips: Sequence[ClipResult], last: int, index: int, params: AggregationParams) -> bool:
    """A long silence ends a play, and so does another track played in between. A failed
    clip says nothing about what played, so it counts as neither."""
    between = _answered(clips[last + 1 : index])
    if len(between) > params.max_gap:
        return True
    counts = Counter(clip.track.key for clip in between if clip.track)
    return any(count >= params.min_hits for count in counts.values())


def _is_play(clips: Sequence[ClipResult], cluster: Cluster, params: AggregationParams) -> bool:
    """A false match can recur, but rarely more than min_hits times; at exactly min_hits,
    a real play matches most of the clips it spans and a recurring false match does not.
    Only clips actually asked count: an inferred clip copies its neighbour's answer."""
    span = len(_asked(clips[cluster[0][0] : cluster[-1][0] + 1]))
    hits = len(_asked(clip for _, clip in cluster))
    return hits > params.min_hits or (hits == params.min_hits and hits / span >= params.min_density)


def _answered(clips: Sequence[ClipResult]) -> list[ClipResult]:
    return [clip for clip in clips if not clip.failed]


def _asked(clips: Iterable[ClipResult]) -> list[ClipResult]:
    return [clip for clip in clips if clip.status is ClipStatus.RECOGNIZED]


def _to_play(track: Track, cluster: Cluster) -> TrackPlay:
    start, end = cluster[0][1].offset_s, cluster[-1][1].end_s
    hits = len(_asked(clip for _, clip in cluster))
    return TrackPlay(track=track, start_s=start, end_s=end, hits=hits)
