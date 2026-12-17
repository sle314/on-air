import asyncio
import math
import time
from collections.abc import Awaitable, Callable
from pathlib import Path

from audio_scraper.locks import file_lock

SLOWDOWN = 2.0
RECOVERY = 0.9


class SharedPace:
    """The next moment a service may be asked, kept in a locked file, so every process on this
    machine that asks it keeps to one pace between them rather than one each."""

    def __init__(self, path: Path, *, clock: Callable[[], float] = time.time) -> None:
        self._path = path
        self._clock = clock

    def book(self, earliest_in_s: float, interval_s: float, max_wait_s: float) -> float:
        """Books the first free turn at least earliest_in_s from now; the wait until it."""
        with file_lock(self._path.with_name(f"{self._path.name}.lock")):
            now = self._clock()
            # Capped, so a clock set back or a garbled file never stalls every process.
            free_at = min(self._free_at(), now + max_wait_s)
            turn = max(now + earliest_in_s, free_at)
            self._path.write_text(repr(turn + interval_s))
        return turn - now

    def _free_at(self) -> float:
        try:
            free_at = float(self._path.read_text())
        except FileNotFoundError, ValueError:
            return -math.inf
        return free_at if math.isfinite(free_at) else -math.inf


class Throttle:
    """Spaces out calls, backing off when told the service refused us and easing back on
    success, so a long run settles at the fastest pace the service tolerates."""

    def __init__(
        self,
        interval_s: float,
        max_interval_s: float = 60.0,
        *,
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
        shared: SharedPace | None = None,
    ) -> None:
        self._shared = shared
        self._base_s = interval_s
        self._max_s = max(interval_s, max_interval_s)
        self.interval_s = interval_s
        self._last_at = -math.inf
        self._clock = clock
        self._sleep = sleep

    async def wait(self) -> None:
        # Measured with the pace as it is now, so a refusal slows the very next call.
        delay = self._last_at + self.interval_s - self._clock()
        if self._shared:
            delay = self._shared.book(max(delay, 0), self.interval_s, self._max_s)
        if delay > 0:
            await self._sleep(delay)
        self._last_at = self._clock()

    def slow_down(self) -> None:
        self.interval_s = min(self._max_s, max(self.interval_s, 1.0) * SLOWDOWN)

    def recover(self) -> None:
        self.interval_s = max(self._base_s, self.interval_s * RECOVERY)

    async def paced[T](
        self, call: Callable[[], Awaitable[T]], refused: Callable[[Exception], bool]
    ) -> T:
        """Makes the call in its turn; a refusal slows the pace, an answer eases it back."""
        await self.wait()
        try:
            result = await call()
        except Exception as error:
            if refused(error):
                self.slow_down()
            raise
        self.recover()
        return result
