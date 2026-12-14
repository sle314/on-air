from collections.abc import Generator
from contextlib import contextmanager

from psycopg import Connection

LOAD_LOCK = "hashtext('audio_scraper.load')"


@contextmanager
def exclusive_load(conn: Connection) -> Generator[None]:
    """Make loads, migrations included, run one at a time on a database: two at once would
    apply the same migration twice or deadlock on the rows both write."""
    conn.execute(f"select pg_advisory_lock({LOAD_LOCK})")
    try:
        yield
    finally:
        conn.execute(f"select pg_advisory_unlock({LOAD_LOCK})")
