import psycopg
from rich.table import Table
from rich.text import Text

from on_air.catalog.musicbrainz import SERVICE as MUSICBRAINZ
from on_air.cli.runtime import console
from on_air.config import Settings
from on_air.db.namesakes import same_named_artists


def namesakes_command() -> None:
    """List the artists sharing a name that MusicBrainz tells apart, to check their songs
    went to the right one."""
    settings = Settings()
    with psycopg.connect(settings.database_url.get_secret_value()) as conn:
        found = same_named_artists(conn, MUSICBRAINZ)
    if not found:
        console.print("No two artists share a name.")
        return
    table = Table(
        title=f"Artists sharing a name: {len(found)}",
        caption="Each has a page of its own at /artists/<address>: open it to check its songs.",
    )
    for column in ("Artist", "Address", "Songs", "MusicBrainz id"):
        table.add_column(column)
    for artist in found:
        table.add_row(
            Text(artist.name), artist.slug, str(artist.songs), artist.external_id or "not matched"
        )
    console.print(table)
