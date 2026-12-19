from datetime import timedelta

import typer

from audio_scraper.cli.runtime import configure_logging, console
from audio_scraper.config import Settings
from audio_scraper.db.lock import LoadLockBusyError, load_connection
from audio_scraper.db.migrate import migrate

# Run before a deploy: better to fail and say why than to wait out a long load unseen.
LOAD_WAIT = timedelta(minutes=5)


def migrate_command() -> None:
    """Apply the database migrations not applied yet, without loading anything."""
    configure_logging()
    try:
        with load_connection(Settings().database_url.get_secret_value(), wait=LOAD_WAIT) as conn:
            applied = migrate(conn)
    except LoadLockBusyError:
        console.print(
            f"[red]Another load kept the database busy for {LOAD_WAIT}; run this again once"
            " it has finished.[/red]"
        )
        raise typer.Exit(1) from None
    if applied:
        console.print(f"Applied migrations: {', '.join(applied)}")
    else:
        console.print("No migrations to apply.")
