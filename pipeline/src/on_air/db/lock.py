from collections.abc import Generator
from contextlib import contextmanager
from datetime import timedelta

import psycopg
from psycopg import Connection

# Keeps the project's old name: a load and a deploy running different versions must still
# wait for each other.
LOAD_LOCK = "hashtext('audio_scraper.load')"


class LoadLockBusyError(Exception):
    """Another load held the database for longer than the caller would wait."""


@contextmanager
def exclusive_load(conn: Connection, *, wait: timedelta | None = None) -> Generator[None]:
    """Make loads, migrations included, run one at a time on a database: two at once would
    apply the same migration twice or deadlock on the rows both write."""
    _lock(conn, wait)
    try:
        yield
    finally:
        conn.execute(f"select pg_advisory_unlock({LOAD_LOCK})")


@contextmanager
def load_connection(database_url: str, *, wait: timedelta | None = None) -> Generator[Connection]:
    with (
        psycopg.connect(database_url, autocommit=True) as conn,
        exclusive_load(conn, wait=wait),
    ):
        yield conn


def _lock(conn: Connection, wait: timedelta | None) -> None:
    if wait is None:
        conn.execute(f"select pg_advisory_lock({LOAD_LOCK})")
        return
    conn.execute(
        "select set_config('lock_timeout', %s, false)", (f"{wait // timedelta(milliseconds=1)}ms",)
    )
    try:
        conn.execute(f"select pg_advisory_lock({LOAD_LOCK})")
    except psycopg.errors.LockNotAvailable as error:
        raise LoadLockBusyError from error
    finally:
        conn.execute("reset lock_timeout")
