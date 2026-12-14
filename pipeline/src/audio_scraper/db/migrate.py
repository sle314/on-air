from importlib.resources import files

from psycopg import Connection

MIGRATIONS = files("audio_scraper.db") / "migrations"


def migrate(conn: Connection) -> list[str]:
    """Apply the numbered SQL files not applied yet, each in its own transaction."""
    conn.execute(
        "create table if not exists schema_migrations"
        " (name text primary key, applied_at timestamptz not null default now())"
    )
    done = {name for (name,) in conn.execute("select name from schema_migrations")}
    scripts = sorted(
        (s for s in MIGRATIONS.iterdir() if s.name.endswith(".sql")), key=lambda s: s.name
    )
    applied = []
    for script in (s for s in scripts if s.name not in done):
        with conn.transaction():
            conn.execute(script.read_bytes())
            conn.execute("insert into schema_migrations (name) values (%s)", (script.name,))
        applied.append(script.name)
    return applied
