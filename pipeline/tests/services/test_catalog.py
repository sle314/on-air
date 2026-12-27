from collections.abc import AsyncGenerator, Mapping
from contextlib import asynccontextmanager
from datetime import date
from pathlib import Path

import pytest

from on_air.answers import Record
from on_air.catalog.facts import (
    FactSources,
    KnownFacts,
)
from on_air.catalog.store import read_catalog
from on_air.config import Settings
from on_air.domain.concerts import (
    BandConcerts,
    Concert,
    ConcertSet,
    ConcertSong,
    concerts_file,
    local_concerts_file,
)
from on_air.domain.models import Track
from on_air.failures import MAX_FAILURES_IN_A_ROW
from on_air.services import catalog as catalog_service
from on_air.services.catalog import catalog_and_facts, played_tracks, refresh_catalog
from on_air.storage import ARTIST_NAMES, MB_ARTISTS, MB_RECORDINGS, PLAYS, JsonStore
from tests.factories import play, track
from tests.fakes import FakeArtists, FakeDetails, NoFacts


def shazam(key: str, **fields: object) -> Track:
    return track(f"shazam:{key}").model_copy(update=fields)


COMPLETE = {"apple_artist_id": "1", "genre": "Rock", "cover_url": "https://img"}


async def test_details_are_fetched_once_for_songs_that_lack_them(tmp_path: Path) -> None:
    store = JsonStore(tmp_path)
    tracks = [shazam("1"), shazam("2", **COMPLETE), shazam("3"), track("local")]
    details = FakeDetails({"shazam:1": shazam("1", genre="Pop", apple_artist_id="9")})
    artists = FakeArtists({"9": "Nine"})
    catalog, complete = await refresh_catalog(store, tracks, details, artists)
    assert complete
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
    catalog, complete = await refresh_catalog(store, tracks, failing, FakeArtists({}, down=True))
    assert not complete
    assert (dict(catalog.details), dict(catalog.artist_names)) == ({}, {})
    retried = FakeDetails({})
    await refresh_catalog(store, tracks, retried, FakeArtists({"9": "Nine"}))
    assert retried.asked == ["shazam:1"]
    assert read_catalog(store).artist_names == {"9": "Nine"}


async def test_an_outage_stops_the_details_after_failures_in_a_row(tmp_path: Path) -> None:
    tracks = [shazam(str(n)) for n in range(MAX_FAILURES_IN_A_ROW + 1)]
    down = FakeDetails({}, failing=frozenset(track.key for track in tracks))
    _, complete = await refresh_catalog(JsonStore(tmp_path), tracks, down, FakeArtists({}))
    assert not complete
    assert down.asked == [track.key for track in tracks[:MAX_FAILURES_IN_A_ROW]]


async def test_songs_shazam_answers_badly_neither_stop_the_rest_nor_leave_it_short(
    tmp_path: Path,
) -> None:
    unreadable = [shazam(f"gone-{n}") for n in range(MAX_FAILURES_IN_A_ROW)]
    details = FakeDetails({}, unreadable=frozenset(track.key for track in unreadable))
    _, complete = await refresh_catalog(
        JsonStore(tmp_path), [*unreadable, shazam("new")], details, FakeArtists({})
    )
    assert details.asked[-1] == "shazam:new"
    assert complete


def test_played_tracks_merge_every_version_of_a_song(settings: Settings) -> None:
    rich = play("a").model_copy(update={"track": track("a").model_copy(update={"genre": "Rock"})})
    JsonStore(settings.runs_dir / "x" / "1").write(PLAYS, [play("a"), play("b")])
    JsonStore(settings.runs_dir / "x" / "2").write(PLAYS, [rich])
    (settings.runs_dir / "x" / "3").mkdir()
    (settings.runs_dir / "x" / "3" / PLAYS.filename).write_text("[{")
    found = {t.key: t for t in played_tracks(settings)}
    assert set(found) == {"a", "b"}
    assert found["a"].genre == "Rock"


async def test_the_artists_file_picks_musicbrainz_artists_and_sets_countries(
    settings: Settings,
) -> None:
    JsonStore(settings.runs_dir / "x" / "1").write(PLAYS, [play("a", artist="Azra")])
    azra = "0b6b1cb5-3b54-4e1f-9c39-a3c0c6a62d1c"
    store = JsonStore(settings.catalog_dir)
    artists: dict[str, Record | None] = {azra: {"id": azra, "country": "HR", "relations": []}}
    store.write(MB_ARTISTS, artists)
    settings.artists_file.write_text(f'[musicbrainz]\nAzra = "{azra}"\n[country]\nKojoti = "HR"\n')
    facts = (await catalog_and_facts(settings, store, offline=True)).facts
    assert facts is not None
    assert facts.artists["azra"].country == "HR"
    assert facts.countries == {"kojoti": "HR"}


async def test_a_band_that_never_aired_is_looked_up_by_its_own_id(settings: Settings) -> None:
    JsonStore(settings.runs_dir / "x" / "1").write(PLAYS, [play("a", artist="Azra")])
    band = "00000000-0000-4000-8000-000000000001"
    settings.bands_dir.mkdir(parents=True, exist_ok=True)
    settings.band_file("invented").write_text(f'slug = "invented"\nmbid = "{band}"\n')
    JsonStore(settings.concerts_dir).write(
        concerts_file("invented"), BandConcerts(band="The Invented")
    )
    store = JsonStore(settings.catalog_dir)
    artists: dict[str, Record | None] = {band: {"id": band, "country": "US", "relations": []}}
    store.write(MB_ARTISTS, artists)
    facts = (await catalog_and_facts(settings, store, offline=True)).facts
    assert facts is not None
    assert facts.artists["the invented"].ids["musicbrainz"] == band
    assert facts.artists["the invented"].country == "US"


async def test_band_songs_no_radio_aired_are_asked_about_too(
    settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    JsonStore(settings.runs_dir / "x" / "1").write(
        PLAYS, [play("a", artist="The Invented", title="Aired Song")]
    )
    settings.bands_dir.mkdir(parents=True, exist_ok=True)
    settings.band_file("invented").write_text('slug = "invented"\nmbid = "m"\n')
    songs = (ConcertSong(title="Aired Song (Live)"), ConcertSong(title="Only Live"))
    concert = Concert(id="c1", date=date(2026, 5, 1), sets=(ConcertSet(songs=songs),))
    JsonStore(settings.concerts_dir).write(
        concerts_file("invented"), BandConcerts(band="The Invented", concerts=(concert,))
    )
    asked = NoFacts()
    sources = FactSources(asked, asked, asked, asked)
    monkeypatch.setattr(catalog_service, "fact_sources", lambda *_: sources)
    await catalog_and_facts(settings, JsonStore(settings.catalog_dir), offline=True)
    assert [song.title for song in asked.songs] == ["Aired Song", "Only Live"]


async def test_a_band_its_load_can_t_name_keeps_the_facts_as_loaded(settings: Settings) -> None:
    band = "00000000-0000-4000-8000-000000000001"
    settings.bands_dir.mkdir(parents=True, exist_ok=True)
    settings.band_file("invented").write_text(f'slug = "invented"\nmbid = "{band}"\n')
    concerts = JsonStore(settings.concerts_dir)
    concerts.write(local_concerts_file("invented"), BandConcerts(band="The Invented"))
    (settings.concerts_dir / concerts_file("invented").filename).write_text("{not json")
    store = JsonStore(settings.catalog_dir)
    artists: dict[str, Record | None] = {band: {"id": band, "country": "US", "relations": []}}
    store.write(MB_ARTISTS, artists)
    # A hosted load reads only concerts written by hand, so the damaged synced file is no matter.
    hosted = (await catalog_and_facts(settings, store, offline=True, by_hand_only=True)).facts
    assert hosted is not None
    assert hosted.artists["the invented"].ids["musicbrainz"] == band
    local = (await catalog_and_facts(settings, store, offline=True)).facts
    assert local is None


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


async def test_names_fetched_before_a_failed_batch_are_kept(tmp_path: Path) -> None:
    store = JsonStore(tmp_path)
    tracks = [shazam(n, **{**COMPLETE, "apple_artist_id": n}) for n in ("1", "2")]
    failing = FakeArtists({"1": "One", "2": "Two"}, batch=1, asked_before_failing=1)
    catalog, complete = await refresh_catalog(store, tracks, FakeDetails({}), failing)
    assert (dict(catalog.artist_names), complete) == ({"1": "One"}, False)
    assert read_catalog(store).artist_names == {"1": "One"}
    again = FakeArtists({"2": "Two"})
    await refresh_catalog(store, tracks, FakeDetails({}), again)
    assert again.asked == [("2",)]


def online(monkeypatch: pytest.MonkeyPatch, details: FakeDetails, sources: NoFacts) -> None:
    @asynccontextmanager
    async def fake_catalog(
        _settings: Settings, _store: JsonStore, _chosen: Mapping[str, str]
    ) -> AsyncGenerator[tuple[FakeDetails, FakeArtists, FactSources]]:
        facts = FactSources(songs=sources, artists=sources, images=sources, countries=sources)
        yield details, FakeArtists({"9": "Nine"}), facts

    monkeypatch.setattr(catalog_service, "open_catalog", fake_catalog)


async def test_facts_stay_as_loaded_until_a_complete_fetch_follows_damage(
    settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    JsonStore(settings.runs_dir / "x" / "1").write(
        PLAYS, [play("shazam:1").model_copy(update={"track": shazam("1", apple_artist_id="9")})]
    )
    names = settings.catalog_dir / ARTIST_NAMES.filename
    names.parent.mkdir(parents=True)
    names.write_text("{")

    online(monkeypatch, FakeDetails({}, failing=frozenset({"shazam:1"})), NoFacts())
    facts = (
        await catalog_and_facts(settings, JsonStore(settings.catalog_dir), offline=False)
    ).facts
    assert facts is None
    [set_aside] = settings.catalog_dir.glob("*.damaged")
    facts = (await catalog_and_facts(settings, JsonStore(settings.catalog_dir), offline=True)).facts
    assert facts is None

    online(monkeypatch, FakeDetails({}), NoFacts(complete=False))
    facts = (
        await catalog_and_facts(settings, JsonStore(settings.catalog_dir), offline=False)
    ).facts
    assert facts is None

    online(monkeypatch, FakeDetails({}), NoFacts())
    facts = (
        await catalog_and_facts(settings, JsonStore(settings.catalog_dir), offline=False)
    ).facts
    assert facts == KnownFacts()
    facts = (await catalog_and_facts(settings, JsonStore(settings.catalog_dir), offline=True)).facts
    assert facts == KnownFacts()
    assert set_aside.read_text() == "{"


async def test_a_file_set_aside_before_counts_until_a_complete_fetch(settings: Settings) -> None:
    kept = (
        settings.catalog_dir / "musicbrainz" / f"{MB_RECORDINGS.filename}.20261201T000000.damaged"
    )
    kept.parent.mkdir(parents=True)
    kept.write_text("{")
    facts = (await catalog_and_facts(settings, JsonStore(settings.catalog_dir), offline=True)).facts
    assert facts is None


async def test_a_damaged_settled_list_is_mended_by_a_complete_fetch(
    settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    settled = settings.catalog_dir / "damaged-settled.json"
    settled.parent.mkdir(parents=True)
    settled.write_text("[")
    facts = (await catalog_and_facts(settings, JsonStore(settings.catalog_dir), offline=True)).facts
    assert facts is None
    online(monkeypatch, FakeDetails({}), NoFacts())
    await catalog_and_facts(settings, JsonStore(settings.catalog_dir), offline=False)
    facts = (await catalog_and_facts(settings, JsonStore(settings.catalog_dir), offline=True)).facts
    assert facts == KnownFacts()
