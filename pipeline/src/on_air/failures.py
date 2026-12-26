MAX_FAILURES_IN_A_ROW = 3


class FailureStreak:
    """Several failures in a row, each after its own retries, mean the service is down or
    blocking us: what is left waits for the next run rather than spending its retries too."""

    def __init__(self) -> None:
        self._in_a_row = 0

    def failed(self) -> bool:
        """Counts a failure; True once there have been enough in a row to stop."""
        self._in_a_row += 1
        return self._in_a_row >= MAX_FAILURES_IN_A_ROW

    def succeeded(self) -> None:
        self._in_a_row = 0
