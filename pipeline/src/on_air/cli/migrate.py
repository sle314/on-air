from datetime import timedelta

import typer

from on_air.cli.runtime import configure_logging, console
from on_air.config import Settings
from on_air.db.lock import LoadLockBusyError, load_connection
from on_air.db.migrate import NewerDatabaseError, migrate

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
    except NewerDatabaseError as error:
        console.print(newer_database_message(error))
        raise typer.Exit(1) from None
    if applied:
        console.print(f"Applied migrations: {', '.join(applied)}")
    else:
        console.print("No migrations to apply.")


def newer_database_message(error: NewerDatabaseError) -> str:
    return (
        f"[red]This database was migrated by newer code ({', '.join(error.names)}). Update"
        " this checkout before using it.[/red]"
    )
