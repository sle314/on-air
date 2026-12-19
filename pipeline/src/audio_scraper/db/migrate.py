from importlib.resources import files

from psycopg import Connection

MIGRATIONS = files("audio_scraper.db") / "migrations"
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
LOCAL_ADDRESSES = {"", "127.0.0.1", "::1"}


def is_local(conn: Connection) -> bool:
    """Connected to this computer rather than a hosted server, judged by where libpq actually
    went, so PGHOST, services, hostaddr and host lists can't make a hosted database look local."""
    return is_local_address(conn.info.host, conn.info.hostaddr)


def is_local_address(host: str, address: str) -> bool:
    """A socket, or a loopback name or address; `address` is empty for a socket."""
    return (host.startswith("/") or host in LOCAL_HOSTS) and address in LOCAL_ADDRESSES


def pending(conn: Connection) -> list[str]:
    """The numbered SQL files not applied yet, in the order they apply."""
    applied = conn.execute("select to_regclass('schema_migrations') is not null").fetchone()
    done = (
        {name for (name,) in conn.execute("select name from schema_migrations")}
        if applied and applied[0]
        else set()
    )
    return sorted(
        s.name for s in MIGRATIONS.iterdir() if s.name.endswith(".sql") and s.name not in done
    )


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
