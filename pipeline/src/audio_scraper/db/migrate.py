from importlib.resources import files

from psycopg import Connection
from psycopg.conninfo import conninfo_to_dict

MIGRATIONS = files("audio_scraper.db") / "migrations"
LOCAL_HOSTS = {"", "localhost", "127.0.0.1", "::1"}


def is_local(database_url: str) -> bool:
    """On this computer, by name or through a socket, rather than a hosted server."""
    host = str(conninfo_to_dict(database_url).get("host") or "")
    return host in LOCAL_HOSTS or host.startswith("/")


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
