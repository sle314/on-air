import fcntl
from pathlib import Path

from on_air.locks import file_lock


def test_a_held_lock_says_it_waits_then_takes_it(tmp_path: Path) -> None:
    path = tmp_path / "x.lock"
    path.touch()
    # A second open file stands in for another process: flock locks are per open file.
    holder = path.open("a")
    fcntl.flock(holder, fcntl.LOCK_EX)

    def release() -> None:
        holder.close()

    with file_lock(path, on_wait=release):
        pass
    assert holder.closed
