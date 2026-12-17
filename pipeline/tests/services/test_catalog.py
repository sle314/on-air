from pathlib import Path

import pytest

from audio_scraper.catalog.facts import KnownFacts
from audio_scraper.catalog.store import read_catalog
from audio_scraper.config import Settings
from audio_scraper.domain.models import Track
from audio_scraper.services.catalog import catalog_and_facts, played_tracks, refresh_catalog
from audio_scraper.storage import MB_RECORDINGS, PLAYS, JsonStore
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


async def test_offline_damaged_answers_keep_the_facts_loaded_before(settings: Settings) -> None:
    store = JsonStore(settings.catalog_dir)
    _, facts = await catalog_and_facts(settings, store, offline=True)
    assert facts == KnownFacts()
    damaged = settings.catalog_dir / MB_RECORDINGS.filename
    damaged.parent.mkdir(parents=True)
    damaged.write_text("{")
    _, facts = await catalog_and_facts(settings, store, offline=True)
    assert facts is None
    assert damaged.read_text() == "{"


class CountingStore(JsonStore):
    def __init__(self, root: Path) -> None:
        super().__init__(root)
        self.writes = 0

    def write_bytes(self, filename: str, data: bytes) -> Path:
        self.writes += 1
        return super().write_bytes(filename, data)


async def test_details_are_saved_together_not_one_write_each(tmp_path: Path) -> None:
    store = CountingStore(tmp_path)
    tracks = [shazam(str(n)) for n in range(5)]
    await refresh_catalog(store, tracks, FakeDetails({}), FakeArtists({}))
    assert store.writes == 1
    assert len(read_catalog(store).details) == 5


class InterruptedDetails(FakeDetails):
    async def track(self, key: str) -> Track | None:
        if len(self.asked) == 2:
            raise KeyboardInterrupt
        return await super().track(key)


async def test_an_interrupted_fetch_keeps_the_details_it_got(tmp_path: Path) -> None:
    store = JsonStore(tmp_path)
    tracks = [shazam(str(n)) for n in range(5)]
    with pytest.raises(KeyboardInterrupt):
        await refresh_catalog(store, tracks, InterruptedDetails({}), FakeArtists({}))
    assert set(read_catalog(store).details) == {"shazam:0", "shazam:1"}
