import typer

from on_air.cli.albums import albums_command
from on_air.cli.analyze import analyze_command
from on_air.cli.backfill import backfill_command
from on_air.cli.compare import compare_command
from on_air.cli.episodes import episodes_command
from on_air.cli.index import index_command
from on_air.cli.load import load_command
from on_air.cli.migrate import migrate_command
from on_air.cli.namesakes import namesakes_command
from on_air.cli.no_country import no_country_command
from on_air.cli.pipeline_login import pipeline_login_command
from on_air.cli.setlists import setlists_command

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
app.command("namesakes")(namesakes_command)
app.command("setlists")(setlists_command)
app.command("albums")(albums_command)
