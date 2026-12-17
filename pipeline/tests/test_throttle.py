from pathlib import Path

import pytest

from audio_scraper.config import Settings
from audio_scraper.context import shazam_throttle
from audio_scraper.throttle import SharedPace, Throttle
from tests.fakes import FakeClock


def throttle(interval_s: float, clock: FakeClock, max_interval_s: float = 60.0) -> Throttle:
    return Throttle(interval_s, max_interval_s, clock=clock, sleep=clock.sleep)


def test_throttle_backs_off_up_to_a_cap_and_recovers_to_its_base() -> None:
    paced = Throttle(2, max_interval_s=10)
    for _ in range(5):
        paced.slow_down()
    assert paced.interval_s == 10
    for _ in range(50):
        paced.recover()
    assert paced.interval_s == 2


def test_slowing_down_from_no_pace_starts_at_two_seconds() -> None:
    paced = Throttle(0)
    paced.slow_down()
    assert paced.interval_s == 2.0
    paced.recover()
    assert paced.interval_s == pytest.approx(1.8)


async def test_throttle_waits_only_for_what_is_left_of_the_interval() -> None:
    clock = FakeClock()
    paced = throttle(2, clock)
    await paced.wait()
    await paced.wait()
    clock.now += 0.5
    await paced.wait()
    clock.now += 5
    await paced.wait()
    assert clock.slept == [2, 1.5]


async def test_a_refused_call_slows_the_pace_and_an_answer_eases_it() -> None:
    clock = FakeClock()
    paced = throttle(0, clock, max_interval_s=10)

    async def refuse() -> None:
        raise ValueError

    async def answer() -> str:
        return "ok"

    with pytest.raises(ValueError):  # noqa: PT011
        await paced.paced(refuse, refused=lambda error: isinstance(error, ValueError))
    assert paced.interval_s == 2.0
    assert await paced.paced(answer, refused=lambda _: True) == "ok"
    assert paced.interval_s == pytest.approx(1.8)


async def test_the_call_right_after_a_refusal_waits_the_slowed_interval() -> None:
    clock = FakeClock()
    paced = throttle(0, clock)

    async def refuse() -> None:
        raise ValueError

    with pytest.raises(ValueError):  # noqa: PT011
        await paced.paced(refuse, refused=lambda _: True)
    await paced.wait()
    assert clock.slept == [2.0]


async def test_a_failure_that_is_no_refusal_keeps_the_pace() -> None:
    paced = throttle(1, FakeClock())

    async def fail() -> None:
        raise KeyError

    with pytest.raises(KeyError):
        await paced.paced(fail, refused=lambda error: isinstance(error, ValueError))
    assert paced.interval_s == 1


def sharing(path: Path, clock: FakeClock, interval_s: float = 2) -> Throttle:
    """A throttle as another process would hold it, keeping the pace in the same file."""
    pace = SharedPace(path, clock=clock)
    return Throttle(interval_s, clock=clock, sleep=clock.sleep, shared=pace)


async def test_processes_sharing_a_pace_take_turns(tmp_path: Path) -> None:
    clock = FakeClock()
    recognition, details = sharing(tmp_path / "shazam", clock), sharing(tmp_path / "shazam", clock)
    for _ in range(2):
        await recognition.wait()
        await details.wait()
    assert clock.slept == [2, 2, 2]


async def test_a_slowed_process_spaces_out_the_others_too(tmp_path: Path) -> None:
    clock = FakeClock()
    refused, other = sharing(tmp_path / "shazam", clock), sharing(tmp_path / "shazam", clock)
    refused.slow_down()
    await refused.wait()
    await other.wait()
    assert clock.slept == [4]


@pytest.mark.parametrize("saved", ["", "soon", "inf", "1e300"])
async def test_a_garbled_or_far_off_pace_never_stalls_for_long(tmp_path: Path, saved: str) -> None:
    clock = FakeClock()
    (tmp_path / "shazam").write_text(saved)
    await sharing(tmp_path / "shazam", clock).wait()
    assert clock.slept in ([], [60])


async def test_recognition_and_song_details_keep_one_shazam_pace(settings: Settings) -> None:
    quick = settings.model_copy(update={"recognizer_interval_s": 0})
    await shazam_throttle(quick).wait()
    assert (settings.pace_dir / "shazam").exists()
