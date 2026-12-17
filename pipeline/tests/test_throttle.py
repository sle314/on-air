import pytest

from audio_scraper.throttle import Throttle


class FakeClock:
    """Time that only moves when the throttle sleeps or a test advances it."""

    def __init__(self) -> None:
        self.now = 1000.0
        self.slept: list[float] = []

    def __call__(self) -> float:
        return self.now

    async def sleep(self, delay_s: float) -> None:
        self.slept.append(delay_s)
        self.now += delay_s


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
