import psycopg
from rich.table import Table
from rich.text import Text

from audio_scraper.catalog.musicbrainz import SERVICE as MUSICBRAINZ
from audio_scraper.cli.runtime import console
from audio_scraper.config import Settings
from audio_scraper.db.no_country import artists_without_country


def no_country_command() -> None:
    """List the artists with no country since the last load, most songs first, to set by
    hand in the artists file."""
    settings = Settings()
    with psycopg.connect(settings.database_url.get_secret_value()) as conn:
        found = artists_without_country(conn, MUSICBRAINZ)
    if not found:
        console.print("Every artist has a country.")
        return
    table = Table(
        title=f"Artists with no country: {len(found)}",
        caption=(
            f"Set them in {settings.artists_file}: a MusicBrainz id only helps an artist not"
            " matched yet; one MusicBrainz knows but places nowhere needs a country."
        ),
    )
    for column in ("Artist", "Songs", "MusicBrainz id"):
        table.add_column(column)
    for artist in found:
        table.add_row(Text(artist.name), str(artist.songs), artist.external_id or "not matched")
    console.print(table)
