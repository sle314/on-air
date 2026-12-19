import typer

from on_air.cli.runtime import console, run
from on_air.config import Settings
from on_air.services.learning import Learned, learn_from_runs


def index_command() -> None:
    """Fingerprint the songs of every analysed episode, so repeats are recognised locally."""
    if not catch_up_index(Settings()):
        raise typer.Exit(1)


def catch_up_index(settings: Settings) -> bool:
    """Indexes what earlier runs left out and reports it; False when a run could not be read."""
    with console.status("Fingerprinting songs of episodes not yet in the index"):
        learned = run(settings, learn_from_runs)
    _report(learned)
    return not learned.unreadable


def _report(learned: Learned) -> None:
    console.print(f"Indexed {learned.recordings} new recordings.")
    if learned.unfetched:
        console.print(
            f"[yellow]Could not fetch the audio of {learned.unfetched} episodes;"
            " the log says why.[/yellow]"
        )
    if learned.unreadable:
        console.print(f"[red]Could not read {learned.unreadable} runs; the log says why.[/red]")
