import asyncio
import time
from collections.abc import Awaitable, Callable

SLOWDOWN = 2.0
RECOVERY = 0.9


class Throttle:
    """Spaces out calls, backing off when told the service refused us and easing back on
    success, so a long run settles at the fastest pace the service tolerates."""

    def __init__(self, interval_s: float, max_interval_s: float = 60.0) -> None:
        self._base_s = interval_s
        self._max_s = max(interval_s, max_interval_s)
        self.interval_s = interval_s
        self._next_at = 0.0

    async def wait(self) -> None:
        delay = self._next_at - time.monotonic()
        if delay > 0:
            await asyncio.sleep(delay)
        self._next_at = time.monotonic() + self.interval_s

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
