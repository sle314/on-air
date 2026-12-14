from audio_scraper.domain.models import ClipResult, ClipStatus
from audio_scraper.recognition.scan import scan
from tests.factories import clips


class ScriptedLookup:
    def __init__(self, *keys: str | None) -> None:
        self.results = clips(*keys)
        self.queried: list[int] = []

    async def __call__(self, offset_s: float) -> ClipResult:
        index = next(i for i, clip in enumerate(self.results) if clip.offset_s == offset_s)
        self.queried.append(index)
        return self.results[index]


async def scanned(lookup: ScriptedLookup, stride: int = 2) -> list[ClipResult]:
    offsets = [clip.offset_s for clip in lookup.results]
    return [result async for result in scan(offsets, stride, lookup)]


async def test_confirmed_song_is_queried_every_other_clip() -> None:
    lookup = ScriptedLookup("a", "a", "a", "a", "a", "a")
    results = await scanned(lookup)
    assert lookup.queried == [0, 2, 4, 5]
    assert [r.track.key if r.track else None for r in results] == ["a"] * 6
    assert [r.status for r in results].count(ClipStatus.INFERRED) == 2
    assert [r.offset_s for r in results] == [c.offset_s for c in lookup.results]


async def test_clip_skipped_where_a_song_may_end_is_queried() -> None:
    lookup = ScriptedLookup("a", "b", "c", "c")
    results = await scanned(lookup)
    assert lookup.queried == [0, 2, 1, 3]
    assert [r.track.key if r.track else None for r in results] == ["a", "b", "c", "c"]
    assert all(r.status is ClipStatus.RECOGNIZED for r in results)


async def test_clips_with_no_match_are_never_skipped_after() -> None:
    lookup = ScriptedLookup(None, None, None)
    await scanned(lookup)
    assert lookup.queried == [0, 1, 2]


async def test_stride_of_one_queries_every_clip() -> None:
    lookup = ScriptedLookup("a", "a", "a", "a")
    await scanned(lookup, stride=1)
    assert lookup.queried == [0, 1, 2, 3]
