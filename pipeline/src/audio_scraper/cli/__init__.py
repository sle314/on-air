import typer

from audio_scraper.cli.analyze import analyze
from audio_scraper.cli.backfill import backfill
from audio_scraper.cli.compare import compare
from audio_scraper.cli.episodes import episodes
from audio_scraper.cli.index import index
from audio_scraper.cli.load import load

app = typer.Typer(no_args_is_help=True, help="Find the songs played in audio episodes.")
app.command()(episodes)
app.command()(analyze)
app.command()(backfill)
app.command()(load)
app.command()(index)
app.command()(compare)
