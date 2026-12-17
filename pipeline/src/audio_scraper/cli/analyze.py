from typing import Annotated

import typer
from rich.markdown import Markdown
from rich.progress import Progress

from audio_scraper.cli.runtime import console, run
from audio_scraper.config import Settings
from audio_scraper.services.analyze import analyze as analyze_episode
from audio_scraper.services.report import render_report, save_report

Seconds = Annotated[float | None, typer.Option(min=1, help="Seconds")]
Count = Annotated[int | None, typer.Option(min=1)]


def analyze_command(
    url: Annotated[str, typer.Argument(help="Episode link, or a path to an audio file")],
    step: Seconds = None,
    clip: Seconds = None,
    min_hits: Count = None,
    stride: Annotated[
        int | None, typer.Option(min=1, help="Query every Nth clip while a found song plays")
    ] = None,
) -> None:
    """Find the tracks played in an episode and compare them with its published tracklist."""
    settings = Settings()
    params = settings.analysis.with_overrides(
        step_s=step, clip_s=clip, min_hits=min_hits, stride=stride
    )
    with Progress(console=console, transient=True) as bar:
        task = bar.add_task("Recognizing clips")

        def report_progress(done: int, total: int) -> None:
            bar.update(task, completed=done, total=total)

        result = run(settings, lambda c: analyze_episode(c, url, params, report_progress))
    path = save_report(settings.runs_dir, result)
    console.print(Markdown(render_report(result)))
    console.print(f"Saved to {path}")
