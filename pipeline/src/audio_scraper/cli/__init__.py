import typer

from audio_scraper.cli.analyze import analyze_command
from audio_scraper.cli.backfill import backfill_command
from audio_scraper.cli.compare import compare_command
from audio_scraper.cli.episodes import episodes_command
from audio_scraper.cli.index import index_command
from audio_scraper.cli.load import load_command
from audio_scraper.cli.migrate import migrate_command
from audio_scraper.cli.no_country import no_country_command
from audio_scraper.cli.pipeline_login import pipeline_login_command

app = typer.Typer(no_args_is_help=True, help="Find the songs played in audio episodes.")
app.command("episodes")(episodes_command)
app.command("analyze")(analyze_command)
app.command("backfill")(backfill_command)
app.command("load")(load_command)
app.command("migrate")(migrate_command)
app.command("pipeline-login")(pipeline_login_command)
app.command("index")(index_command)
app.command("compare")(compare_command)
app.command("no-country")(no_country_command)
