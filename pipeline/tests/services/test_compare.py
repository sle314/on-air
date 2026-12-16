from pathlib import Path

import pytest

from audio_scraper.config import Settings
from audio_scraper.services.analyze import analyze
from audio_scraper.services.compare import NotAnalysedError, compare_episode
from tests.conftest import make_context
from tests.fakes import FakeRecognizer, FakeSource
from tests.services.test_analyze import ANSWERS, PARAMS, URL


@pytest.fixture(autouse=True)
def _local_audio(monkeypatch: pytest.MonkeyPatch, audio_file: Path) -> None:
    monkeypatch.setattr(FakeSource, "audio_file", audio_file)


async def test_asks_only_the_gaps_then_every_clip_never_twice(settings: Settings) -> None:
    source = FakeSource()
    analysed = await analyze(
        make_context(settings, source, FakeRecognizer(ANSWERS)), URL, PARAMS, lambda *_: None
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


async def test_an_episode_not_analysed_is_refused(settings: Settings) -> None:
    source = FakeSource()
    context = make_context(settings, source, FakeRecognizer([]))
    episode = await source.episode(URL)
    with pytest.raises(NotAnalysedError):
        await compare_episode(context, episode, FakeRecognizer([]), gaps_only=True)
