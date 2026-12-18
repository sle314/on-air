import typer

from audio_scraper.cli.runtime import console, run
from audio_scraper.config import Settings
from audio_scraper.services.learning import learn_from_runs


def index_command() -> None:
    """Fingerprint the songs of every analysed episode, so repeats are recognised locally."""
    settings = Settings()
    learned = run(settings, learn_from_runs)
    console.print(f"Indexed {learned.recordings} new recordings.")
    if learned.unfetched:
        console.print(
            f"[yellow]Could not fetch the audio of {learned.unfetched} episodes;"
            " the log says why.[/yellow]"
        )
    if learned.unreadable:
        console.print(f"[red]Could not read {learned.unreadable} runs; the log says why.[/red]")
        raise typer.Exit(1)
