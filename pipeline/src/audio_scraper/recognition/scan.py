from collections.abc import AsyncIterator, Awaitable, Callable, Sequence

from audio_scraper.domain.models import ClipResult, ClipStatus

type Lookup = Callable[[float], Awaitable[ClipResult]]


async def scan(offsets: Sequence[float], stride: int, lookup: Lookup) -> AsyncIterator[ClipResult]:
    """Once a clip matches a song, query only every stride-th clip while it plays: a skipped
    clip still followed by that song takes its match, and one where it may have ended is
    queried after all. Results come in offset order."""
    last: ClipResult | None = None
    index = 0
    while index < len(offsets):
        ahead = index + stride - 1
        if stride > 1 and ahead < len(offsets) and last and last.track:
            batch = await _skip_ahead(last, offsets[index:ahead], offsets[ahead], lookup)
        else:
            batch = [await lookup(offsets[index])]
        for result in batch:
            yield result
        last = batch[-1]
        index += len(batch)


async def _skip_ahead(
    playing: ClipResult, skipped: Sequence[float], ahead_s: float, lookup: Lookup
) -> list[ClipResult]:
    ahead = await lookup(ahead_s)
    if playing.track and ahead.track and playing.track.key == ahead.track.key:
        status = ClipStatus.INFERRED
        fill = [playing.model_copy(update={"offset_s": o, "status": status}) for o in skipped]
    else:
        fill = [await lookup(offset) for offset in skipped]
    return [*fill, ahead]
