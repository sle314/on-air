import typer

from audio_scraper.cli.runtime import configure_logging, console
from audio_scraper.config import Settings
from audio_scraper.db.lock import load_connection
from audio_scraper.db.login import UnsafeLoginError, hand_over_schema
from audio_scraper.db.migrate import migrate


def pipeline_login_command() -> None:
    """Give AUDIO_SCRAPER_DATABASE_URL's login the schema, so load and migrate run without the
    admin login; run once with AUDIO_SCRAPER_ADMIN_DATABASE_URL set, and again to change its
    password."""
    configure_logging()
    settings = Settings()
    if settings.admin_database_url is None:
        console.print("[red]Set AUDIO_SCRAPER_ADMIN_DATABASE_URL to the admin's address.[/red]")
        raise typer.Exit(1)
    with load_connection(settings.admin_database_url.get_secret_value()) as admin:
        # Everything the migrations create must exist before it changes hands.
        migrate(admin)
        try:
            user = hand_over_schema(admin, settings.database_url.get_secret_value())
        except UnsafeLoginError as error:
            console.print(f"[red]{error}[/red]")
            raise typer.Exit(1) from None
    console.print(f"The schema now belongs to {user}; load and migrate can use it.")
