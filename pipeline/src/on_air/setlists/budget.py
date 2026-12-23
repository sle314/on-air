import time
from collections.abc import Callable

from pydantic import BaseModel, TypeAdapter

from on_air.locks import file_lock
from on_air.storage import Artifact, JsonStore

DAY_S = 24 * 60 * 60


class RequestTimes(BaseModel):
    sent_at: list[float]


REQUEST_TIMES = Artifact("setlistfm-requests.json", TypeAdapter(RequestTimes))


class BudgetSpentError(Exception):
    """Every request allowed in the last 24 hours has been sent."""

    def __init__(self, limit: int) -> None:
        super().__init__(f"all {limit} setlist.fm requests allowed a day have been sent")
        self.limit = limit


class DailyBudget:
    """How many requests may be sent in any 24 hours, counted on disk across runs. setlist.fm
    doesn't say when its day starts, so a rolling day keeps under its limit whichever it is.
    A damaged count raises rather than reading as none sent."""

    def __init__(
        self, store: JsonStore, limit: int, *, clock: Callable[[], float] = time.time
    ) -> None:
        self._store = store
        self.limit = limit
        self._clock = clock

    @property
    def used(self) -> int:
        return len(self._recent())

    def spend(self) -> None:
        # Locked so two runs at once cannot both read the same count and overdraw the budget.
        with file_lock(self._store.root / f"{REQUEST_TIMES.filename}.lock"):
            recent = self._recent()
            if len(recent) >= self.limit:
                raise BudgetSpentError(self.limit)
            self._store.write(REQUEST_TIMES, RequestTimes(sent_at=[*recent, self._clock()]))

    def _recent(self) -> list[float]:
        sent = self._store.read(REQUEST_TIMES)
        since = self._clock() - DAY_S
        return [at for at in sent.sent_at if at > since] if sent else []
