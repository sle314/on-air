import time

import pytest

from audio_scraper.throttle import Throttle


def test_throttle_backs_off_up_to_a_cap_and_recovers_to_its_base() -> None:
    throttle = Throttle(2, max_interval_s=10)
    for _ in range(5):
        throttle.slow_down()
    assert throttle.interval_s == 10
    for _ in range(50):
        throttle.recover()
    assert throttle.interval_s == 2


async def test_throttle_spaces_out_calls() -> None:
    throttle = Throttle(0.05)
    started = time.monotonic()
    for _ in range(3):
        await throttle.wait()
    assert time.monotonic() - started >= 0.1


async def test_a_refused_call_slows_the_pace_and_an_answer_eases_it() -> None:
    throttle = Throttle(0, max_interval_s=0.01)

    async def refuse() -> None:
        raise ValueError

    async def answer() -> str:
        return "ok"

    with pytest.raises(ValueError):  # noqa: PT011
        await throttle.paced(refuse, refused=lambda error: isinstance(error, ValueError))
    slowed = throttle.interval_s
    assert slowed > 0
    assert await throttle.paced(answer, refused=lambda _: True) == "ok"
    assert throttle.interval_s < slowed
