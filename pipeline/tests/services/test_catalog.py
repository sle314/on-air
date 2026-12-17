from pathlib import Path

from audio_scraper.catalog.store import read_catalog
from audio_scraper.config import Settings
from audio_scraper.domain.models import Track
from audio_scraper.services.catalog import played_tracks, refresh_catalog
from audio_scraper.storage import PLAYS, JsonStore
from tests.factories import play, track
from tests.fakes import FakeArtists, FakeDetails


def shazam(key: str, **fields: object) -> Track:
    return track(f"shazam:{key}").model_copy(update=fields)


COMPLETE = {"apple_artist_id": "1", "genre": "Rock", "cover_url": "https://img"}


async def test_details_are_fetched_once_for_songs_that_lack_them(tmp_path: Path) -> None:
    store = JsonStore(tmp_path)
    tracks = [shazam("1"), shazam("2", **COMPLETE), shazam("3"), track("local")]
    details = FakeDetails({"shazam:1": shazam("1", genre="Pop", apple_artist_id="9")})
    artists = FakeArtists({"9": "Nine"})
    catalog = await refresh_catalog(store, tracks, details, artists)
    assert details.asked == ["shazam:1", "shazam:3"]
    assert catalog.track(tracks[0]).genre == "Pop"
    assert catalog.artist_names == {"1": None, "9": "Nine"}
    again = FakeDetails({})
    await refresh_catalog(store, tracks, again, FakeArtists({}))
    assert again.asked == []
    assert read_catalog(store) == catalog


async def test_failed_fetches_are_tried_again_next_time(tmp_path: Path) -> None:
    store = JsonStore(tmp_path)
    tracks = [shazam("1", apple_artist_id="9")]
    failing = FakeDetails({}, failing=frozenset({"shazam:1"}))
    catalog = await refresh_catalog(store, tracks, failing, FakeArtists({}, down=True))
    assert (dict(catalog.details), dict(catalog.artist_names)) == ({}, {})
    retried = FakeDetails({})
    await refresh_catalog(store, tracks, retried, FakeArtists({"9": "Nine"}))
    assert retried.asked == ["shazam:1"]
    assert read_catalog(store).artist_names == {"9": "Nine"}


def test_played_tracks_merge_every_version_of_a_song(settings: Settings) -> None:
    rich = play("a").model_copy(update={"track": track("a").model_copy(update={"genre": "Rock"})})
    JsonStore(settings.runs_dir / "x" / "1").write(PLAYS, [play("a"), play("b")])
    JsonStore(settings.runs_dir / "x" / "2").write(PLAYS, [rich])
    (settings.runs_dir / "x" / "3").mkdir()
    (settings.runs_dir / "x" / "3" / PLAYS.filename).write_text("[{")
    found = {t.key: t for t in played_tracks(settings)}
    assert set(found) == {"a", "b"}
    assert found["a"].genre == "Rock"
