from datetime import date

from on_air.catalog.band_artists import band_artists
from on_air.config import Settings
from on_air.domain.concerts import BandConcerts, Concert, ConcertSet, ConcertSong, concerts_file
from on_air.storage import JsonStore
from tests.setlists.test_fetch import MBID


def test_bands_the_artists_they_covered_and_their_songs_are_looked_up(settings: Settings) -> None:
    settings.bands_dir.mkdir(parents=True)
    (settings.bands_dir / "the-invented.toml").write_text(
        f'slug = "the-invented"\nmbid = "{MBID}"\n'
    )
    songs = (ConcertSong(title="Own Song"), ConcertSong(title="Borrowed", artist="Someone Else"))
    concert = Concert(id="c1", date=date(2026, 5, 1), sets=(ConcertSet(songs=songs),))
    JsonStore(settings.concerts_dir).write(
        concerts_file("the-invented"), BandConcerts(band="The Invented", concerts=(concert,))
    )
    found = band_artists(settings)
    assert found.looked_up == ["Someone Else", "The Invented"]
    assert {(song.artist, song.title) for song in found.songs.values()} == {
        ("The Invented", "Own Song"),
        ("Someone Else", "Borrowed"),
    }
