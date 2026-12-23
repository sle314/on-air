from importlib.resources import files

from psycopg import Connection

from on_air.http import LOCAL_HOSTS

MIGRATIONS = files("on_air.db") / "migrations"
LOCAL_ADDRESSES = {"", "127.0.0.1", "::1"}


def is_local(conn: Connection) -> bool:
    """Connected to this computer rather than a hosted server, judged by where libpq actually
    went, so PGHOST, services, hostaddr and host lists can't make a hosted database look local."""
    return is_local_address(conn.info.host, conn.info.hostaddr)


def is_local_address(host: str, address: str) -> bool:
    """A socket, or a loopback name or address; `address` is empty for a socket."""
    return (host.startswith("/") or host in LOCAL_HOSTS) and address in LOCAL_ADDRESSES


class NewerDatabaseError(Exception):
    """The database holds migrations this code doesn't have: it was migrated by newer code."""

    def __init__(self, names: list[str]) -> None:
        super().__init__(", ".join(names))
        self.names = names


def pending(conn: Connection) -> list[str]:
    """The numbered SQL files not applied yet, in the order they apply. Refuses a database
    migrated past this code, which would otherwise look up to date to it."""
    exists = conn.execute("select to_regclass('schema_migrations') is not null").fetchone()
    done = (
        {name for (name,) in conn.execute("select name from schema_migrations")}
        if exists and exists[0]
        else set()
    )
    ours = {s.name for s in MIGRATIONS.iterdir() if s.name.endswith(".sql")}
    if newer := sorted(done - ours):
        raise NewerDatabaseError(newer)
    return sorted(ours - done)


def migrate(conn: Connection) -> list[str]:
    """Apply the numbered SQL files not applied yet, each in its own transaction."""
    conn.execute(
        "create table if not exists schema_migrations"
        " (name text primary key, applied_at timestamptz not null default now())"
    )
    applied = pending(conn)
    for name in applied:
        with conn.transaction():
            conn.execute((MIGRATIONS / name).read_bytes())
            conn.execute("insert into schema_migrations (name) values (%s)", (name,))
    return applied
