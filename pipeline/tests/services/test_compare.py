import pytest

from audio_scraper.config import Settings
from audio_scraper.services.analyze import analyze
from audio_scraper.services.compare import NotAnalysedError, compare_episode
from audio_scraper.storage import CLIPS, RUN, JsonStore, episode_dir
from tests.conftest import make_context
from tests.factories import SCAN_ANSWERS, SCAN_PARAMS, SCAN_URL
from tests.fakes import FakeRecognizer, FakeSource, no_progress

pytestmark = pytest.mark.usefixtures("fake_source_audio")


async def test_asks_only_the_gaps_then_every_clip_never_twice(settings: Settings) -> None:
    source = FakeSource()
    analysed = await analyze(
        make_context(settings, source, FakeRecognizer(SCAN_ANSWERS)),
        SCAN_URL,
        SCAN_PARAMS,
        no_progress,
    )
    context = make_context(settings, source, FakeRecognizer([]))

    gaps = FakeRecognizer(["c"])
    found = await compare_episode(context, analysed.episode, gaps, gaps_only=True)
    assert (gaps.calls, found.asked) == (1, 1)
    assert [(play.track.key, play.start_s) for play in found.theirs] == [("c", 40)]
    assert [play.track.key for play in found.ours] == ["a", "b"]

    every = FakeRecognizer(["a", "a", "b", "b"])
    found = await compare_episode(context, analysed.episode, every, gaps_only=False)
    assert (every.calls, found.asked) == (4, 4)
    assert [play.track.key for play in found.theirs] == ["a", "b"]

    again = FakeRecognizer([])
    await compare_episode(context, analysed.episode, again, gaps_only=False)
    assert again.calls == 0


async def test_clips_of_another_length_are_asked_again(settings: Settings) -> None:
    source = FakeSource()
    analysed = await analyze(
        make_context(settings, source, FakeRecognizer(SCAN_ANSWERS)),
        SCAN_URL,
        SCAN_PARAMS,
        no_progress,
    )
    context = make_context(settings, source, FakeRecognizer([]))
    first = FakeRecognizer(["a", "a", "b", "b", "c"])
    await compare_episode(context, analysed.episode, first, gaps_only=False)
    run_store = JsonStore(episode_dir(settings.runs_dir, analysed.episode))
    record = run_store.read(RUN)
    assert record is not None
    shorter = record.params.model_copy(update={"clip_s": 10})
    run_store.write(RUN, record.model_copy(update={"params": shorter}))

    again = FakeRecognizer(["a", "a", "b", "b", "c"])
    await compare_episode(context, analysed.episode, again, gaps_only=False)
    assert again.calls == first.calls == 5
    cache = JsonStore(episode_dir(settings.compare_dir / again.name, analysed.episode))
    lengths = {clip.length_s for clip in cache.read(CLIPS) or []}
    assert lengths == {10, 12}


async def test_an_episode_not_analysed_is_refused(settings: Settings) -> None:
    source = FakeSource()
    context = make_context(settings, source, FakeRecognizer([]))
    episode = await source.episode(SCAN_URL)
    with pytest.raises(NotAnalysedError):
        await compare_episode(context, episode, FakeRecognizer([]), gaps_only=True)


async def test_a_damaged_answer_cache_is_set_aside_and_asked_again(settings: Settings) -> None:
    source = FakeSource()
    analysed = await analyze(
        make_context(settings, source, FakeRecognizer(SCAN_ANSWERS)),
        SCAN_URL,
        SCAN_PARAMS,
        no_progress,
    )
    context = make_context(settings, source, FakeRecognizer([]))
    compared = episode_dir(settings.compare_dir / "fake", analysed.episode)
    compared.mkdir(parents=True)
    (compared / CLIPS.filename).write_text("[{")
    gaps = FakeRecognizer(["c"])
    found = await compare_episode(context, analysed.episode, gaps, gaps_only=True)
    assert found.asked == 1
    assert [kept.read_text() for kept in compared.glob(f"{CLIPS.filename}.*.damaged")] == ["[{"]
