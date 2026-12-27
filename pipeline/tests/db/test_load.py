from collections.abc import AsyncGenerator, Mapping
from contextlib import asynccontextmanager
from datetime import date, timedelta
from pathlib import Path

import httpx
import psycopg
import pytest
import respx
from tests.db.commands import point_commands_at
from tests.factories import (
    COVER,
    EKV,
    IMAGE,
    ISRC,
    dump,
    listed,
    play,
    reference,
    released,
    rows,
    write_run,
)
from tests.fakes import FakeArtists, FakeDetails, NoFacts
from typer.testing import CliRunner

from on_air.catalog.facts import (
    ArtistFacts,
    FactSources,
    KnownFacts,
    SongFacts,
)
from on_air.catalog.musicbrainz import SERVICE as MUSICBRAINZ
from on_air.catalog.store import Catalog
from on_air.cli import app
from on_air.config import Settings
from on_air.db.catalog import TrackWriter
from on_air.db.load import load_all
from on_air.db.lock import LOAD_LOCK, exclusive_load
from on_air.db.migrate import MIGRATIONS, is_local, is_local_address, migrate
from on_air.db.namesakes import same_named_artists
from on_air.evaluation.score import evaluate
from on_air.services import catalog as catalog_service
from on_air.storage import (
    ARTIST_NAMES,
    EPISODE,
    EPISODES,
    EVALUATION,
    MB_RECORDINGS,
    PLAYS,
    JsonStore,
    episode_dir,
)

SLUG = "glazbeni-kurikulum"


@pytest.fixture
def migrated_env(migrated_url: str, settings: Settings, monkeypatch: pytest.MonkeyPatch) -> None:
    point_commands_at(migrated_url, settings, monkeypatch)


@pytest.fixture
def empty_env(database_url: str, settings: Settings, monkeypatch: pytest.MonkeyPatch) -> None:
    point_commands_at(database_url, settings, monkeypatch)


def test_migrations_apply_once(conn: psycopg.Connection) -> None:
    assert migrate(conn) == []
    names = rows(conn, "select name from schema_migrations order by name")
    assert [name for (name,) in names] == [
        "0001_initial.sql",
        "0002_clips_from_index.sql",
        "0003_catalog.sql",
        "0004_external_ids.sql",
        "0005_recording_required.sql",
        "0006_airings.sql",
        "0007_version_key.sql",
        "0008_unchecked_clips.sql",
        "0009_countries.sql",
        "0010_artist_images.sql",
        "0011_artist_countries.sql",
        "0012_slugs.sql",
        "0013_retired_slugs.sql",
        "0014_first_released_in.sql",
        "0015_series_and_events.sql",
        "0016_rename_to_series_and_events.sql",
        "0017_concerts.sql",
        "0018_concerts_from_band_files.sql",
        "0019_concert_marks.sql",
        "0020_favorites.sql",
        "0021_favorite_concerts.sql",
        "0022_albums.sql",
        "0023_album_song_tracks.sql",
        "0024_drop_album_song_title_key.sql",
        "0025_artist_image_kind.sql",
        "0026_recording_covers.sql",
    ]


def test_load_is_idempotent_and_keeps_listed_air_dates(
    conn: psycopg.Connection, settings: Settings
) -> None:
    episodes = [listed(4), listed(11)]
    JsonStore(settings.listings_dir / SLUG).write(EPISODES, episodes)
    write_run(settings, episodes[1], [play("a", 0), play("b", 150)])
    first = load_all(conn, settings)
    loaded = dump(conn)
    again = load_all(conn, settings)
    assert dump(conn) == loaded
    assert first.model_copy(update={"changes": again.changes}) == again
    assert again.changes.nothing
    assert (first.shows, first.episodes, first.analysed, first.plays) == (1, 2, 1, 2)
    assert rows(conn, "select count(*) from detections") == [(2,)]
    played = "select e.aired_on, s.slug from detections p join events e on e.id = p.event_id"
    assert set(rows(conn, played + " join series s on s.id = e.series_id")) == {
        (date(2026, 12, 11), SLUG)
    }


def test_a_load_reports_what_it_added_or_changed(
    conn: psycopg.Connection, settings: Settings
) -> None:
    listing = JsonStore(settings.listings_dir / SLUG)
    listing.write(EPISODES, [listed(4)])
    first = load_all(conn, settings).changes
    assert first.shows == ("Glazbeni kurikulum Borisa Jokića",)
    assert [(e.aired, e.songs) for e in first.listed] == [(date(2026, 12, 4), 0)]
    assert first.analysed == ()

    listing.write(EPISODES, [listed(4), listed(11)])
    write_run(settings, listed(4), [play("a", 0), play("b", 150)])
    write_run(settings, listed(11), [play("a", 0)])
    second = load_all(conn, settings).changes
    assert second.shows == ()
    assert [e.aired for e in second.listed] == [date(2026, 12, 11)]
    assert [(e.aired, e.songs) for e in second.analysed] == [
        (date(2026, 12, 11), 1),
        (date(2026, 12, 4), 2),
    ]

    write_run(settings, listed(4), [play("a", 0), play("c", 150)])
    third = load_all(conn, settings).changes
    assert [(e.aired, e.songs) for e in third.reanalysed] == [(date(2026, 12, 4), 2)]
    assert (third.listed, third.analysed) == ((), ())


@pytest.mark.usefixtures("empty_env")
def test_the_load_command_lists_changes_and_says_when_nothing_is_new(settings: Settings) -> None:
    episodes = [listed(day) for day in range(1, 13)]
    JsonStore(settings.listings_dir / SLUG).write(EPISODES, episodes)
    first = CliRunner().invoke(app, ["load", "--offline"], terminal_width=200)
    assert first.exit_code == 0, first.output
    assert "0003_catalog.sql" in first.output
    assert "Newly listed: 12" in first.output
    assert "and 2 more; --all lists them" in first.output
    assert "2026-12-12" in first.output
    assert "2026-12-01" not in first.output

    write_run(settings, episodes[0], [play("a", 0)])
    second = CliRunner().invoke(app, ["load", "--offline", "--all"], terminal_width=200)
    assert second.exit_code == 0, second.output
    assert "Newly analysed: 1" in second.output
    assert "2026-12-01" in second.output

    third = CliRunner().invoke(app, ["load", "--offline"])
    assert third.exit_code == 0, third.output
    assert "Nothing new since the last load." in third.output


def test_reloading_replaces_plays_and_keeps_track_metadata(
    conn: psycopg.Connection, settings: Settings
) -> None:
    found = listed(11)
    JsonStore(settings.listings_dir / SLUG).write(EPISODES, [found])
    rich = play("a", 0)
    rich = rich.model_copy(update={"track": rich.track.model_copy(update={"genre": "Rock"})})
    write_run(settings, found, [rich, play("b", 150)])
    load_all(conn, settings)
    write_run(settings, found, [play("a", 0)], failed_at=(540.0,))
    load_all(conn, settings)
    assert rows(conn, "select count(*) from detections") == [(1,)]
    assert rows(conn, "select genre from tracks where key = 'a'") == [("Rock",)]
    assert rows(conn, "select failed, failed_at from analysis_runs") == [(1, [540.0])]


def test_a_show_file_and_a_listing_replace_what_they_no_longer_say(
    conn: psycopg.Connection, settings: Settings, tmp_path: Path
) -> None:
    shows = tmp_path / "shows"
    shows.mkdir()
    show = settings.show_file(SLUG).read_text()
    assert 'weekday = "friday"' in show
    (shows / f"{SLUG}.toml").write_text(f'description = "Weekly"\n{show}')
    edited = settings.model_copy(update={"shows_dir": shows})
    listing = JsonStore(settings.listings_dir / SLUG)
    listing.write(EPISODES, [listed(11)])
    write_run(settings, listed(11), [play("a")])
    load_all(conn, edited)
    assert rows(conn, "select weekday, description from series") == [(4, "Weekly")]
    assert rows(conn, "select aired_on from events") == [(date(2026, 12, 11),)]

    (shows / f"{SLUG}.toml").write_text(show.replace('weekday = "friday"\n', ""))
    listing.write(EPISODES, [listed(11).model_copy(update={"aired_on": None})])
    load_all(conn, edited)
    assert rows(conn, "select weekday, description from series") == [(None, None)]
    assert rows(conn, "select aired_on from events") == [(None,)]


def test_a_run_no_listing_names_keeps_what_an_earlier_listing_gave_its_episode(
    conn: psycopg.Connection, settings: Settings
) -> None:
    listing = JsonStore(settings.listings_dir / SLUG)
    listing.write(EPISODES, [listed(11)])
    write_run(settings, listed(11), [play("a")])
    load_all(conn, settings)
    listing.write(EPISODES, [])
    load_all(conn, settings)
    listed_with = "select e.aired_on, s.slug from events e join series s on s.id = e.series_id"
    assert rows(conn, listed_with) == [(date(2026, 12, 11), SLUG)]


def test_unfinished_runs_and_unlisted_episodes(
    conn: psycopg.Connection, settings: Settings
) -> None:
    store = JsonStore(episode_dir(settings.runs_dir, listed(4)))
    store.write(EPISODE, listed(4))
    write_run(settings, listed(18), [play("a", 0)])
    summary = load_all(conn, settings)
    assert (summary.analysed, summary.plays) == (1, 1)
    assert rows(conn, "select series_id from events") == [(None,)]


def test_a_run_without_its_episode_is_skipped_not_counted(
    conn: psycopg.Connection, settings: Settings, caplog: pytest.LogCaptureFixture
) -> None:
    write_run(settings, listed(11), [play("a", 0)])
    write_run(settings, listed(18), [play("b", 0)])
    (episode_dir(settings.runs_dir, listed(18)) / EPISODE.filename).unlink()
    summary = load_all(conn, settings)
    assert (summary.analysed, summary.plays, summary.skipped) == (1, 1, 1)
    assert [r.message for r in caplog.records if r.levelname == "WARNING"] == ["run_incomplete"]


def test_a_run_without_evaluation_clears_the_old_scores(
    conn: psycopg.Connection, settings: Settings
) -> None:
    found = listed(11)
    write_run(settings, found, [play("a")])
    store = JsonStore(episode_dir(settings.runs_dir, found))
    store.write(EVALUATION, evaluate([reference("Artist", "Song a")], [play("a")]))
    load_all(conn, settings)
    assert rows(conn, "select recall from analysis_runs") == [(1.0,)]
    store.delete(EVALUATION)
    load_all(conn, settings)
    assert rows(conn, "select recall, precision from analysis_runs") == [(None, None)]


def test_damaged_files_are_skipped_and_keep_what_they_loaded_before(
    conn: psycopg.Connection, settings: Settings, caplog: pytest.LogCaptureFixture
) -> None:
    found = listed(11)
    JsonStore(settings.listings_dir / SLUG).write(EPISODES, [found])
    write_run(settings, found, [play("a"), play("b", 120)])
    load_all(conn, settings)
    run_dir = episode_dir(settings.runs_dir, found)
    (run_dir / PLAYS.filename).write_text("[{")
    (settings.listings_dir / SLUG / EPISODES.filename).write_text("[{")
    summary = load_all(conn, settings)
    assert (summary.plays, summary.skipped) == (0, 2)
    warned = [r.message for r in caplog.records if r.levelname == "WARNING"]
    assert warned == ["cache_file_damaged", "run_unreadable"]
    assert rows(conn, "select count(*) from detections") == [(2,)]
    assert rows(conn, "select count(*) from events where series_id is null") == [(0,)]


def test_copies_of_one_recording_count_as_one_and_versions_stay_apart(
    conn: psycopg.Connection, settings: Settings
) -> None:
    plays = [
        released("a1", "Queen", "Somebody To Love", isrc="GBUM71405411"),
        released("a2", "Queen", "Somebody To Love (Remastered)", isrc="GBUM71405411"),
        released("a3", "Queen", "Somebody To Love"),
        released("b1", "Queen", "Somebody To Love (Live)"),
        released("c1", "Aretha Franklin", "Somebody To Love"),
        released("d1", "Otis Redding", "Respect", isrc="USAT21200001"),
        released("d2", "Otis Redding", "Respect", isrc="USAT21200002"),
        released("d3", "Otis Redding", "Respect"),
    ]
    write_run(settings, listed(11), plays)
    load_all(conn, settings)
    groups = rows(
        conn,
        "select string_agg(key, ',' order by key) from tracks group by recording order by 1",
    )
    assert groups == [("a1,a2,a3",), ("b1",), ("c1",), ("d1",), ("d2",), ("d3",)]
    assert rows(conn, "select count(*) from recordings") == [(6,)]


def test_artists_are_credited_and_names_join_their_apple_artist(
    conn: psycopg.Connection, settings: Settings
) -> None:
    plays = [
        released("a", "Mac Miller & Empire Of The Sun", "Song", apple_artist_id="1"),
        released("b", "Empire of the Sun", "Walking On A Dream", apple_artist_id="2"),
        released("c", "Nick Cave & The Bad Seeds", "Red Right Hand", apple_artist_id="3"),
        released("d", "Unknown Band", "Demo"),
    ]
    write_run(settings, listed(11), plays)
    names = {"1": "Mac Miller", "2": "Empire Of The Sun", "3": "Nick Cave & The Bad Seeds"}
    load_all(conn, settings, Catalog(artist_names=names))
    credited = rows(
        conn,
        "select t.key, string_agg(a.name, ' + ' order by c.position) from tracks t"
        " join track_artists c on c.track_id = t.id join artists a on a.id = c.artist_id"
        " group by t.key order by 1",
    )
    assert credited == [
        ("a", "Mac Miller + Empire Of The Sun"),
        ("b", "Empire Of The Sun"),
        ("c", "Nick Cave & The Bad Seeds"),
        ("d", "Unknown Band"),
    ]
    assert rows(conn, "select count(*) from artists") == [(4,)]
    load_all(conn, settings, Catalog(artist_names=names))
    assert rows(conn, "select count(*) from artists") == [(4,)]
    identified = rows(
        conn,
        "select a.name, x.provider, x.external_id from artist_external_ids x"
        " join artists a on a.id = x.artist_id order by 3",
    )
    assert identified == [
        ("Mac Miller", "apple_music", "1"),
        ("Empire Of The Sun", "apple_music", "2"),
        ("Nick Cave & The Bad Seeds", "apple_music", "3"),
    ]


def test_compilations_become_one_artist_beside_ones_loaded_under_store_ids(
    conn: psycopg.Connection, settings: Settings
) -> None:
    # As loaded before every compilation was one artist: each under its store id.
    stale = rows(
        conn,
        "insert into artists (key, name, name_key) values ('apple:36270', 'Various Artists',"
        " 'various artists') returning id",
    )
    conn.execute(
        "insert into artist_external_ids (artist_id, provider, external_id)"
        " values (%s, 'apple_music', '36270')",
        (stale[0][0],),
    )
    plays = [
        released("a", "Various Artists", "One", apple_artist_id="36270"),
        released("b", "ExYu VA", "Two", apple_artist_id="1766528142"),
    ]
    write_run(settings, listed(11), plays)
    names = {"36270": "Various Artists", "1766528142": "ExYu VA"}
    load_all(conn, settings, Catalog(artist_names=names))
    credited = rows(
        conn,
        "select t.key, a.name from tracks t join track_artists c on c.track_id = t.id"
        " join artists a on a.id = c.artist_id order by 1",
    )
    assert credited == [("a", "Various Artists"), ("b", "Various Artists")]
    assert rows(conn, "select count(*) from artists") == [(1,)]


def test_names_set_by_hand_as_one_artist_become_one(
    conn: psycopg.Connection, settings: Settings
) -> None:
    band = "Pips, Chips & Videoclips"
    plays = [
        released("a", "Pips & chips & Videoclips", "Nogomet", apple_artist_id="1"),
        released("b", "chips & Videoclips & Pips", "Zdenka", apple_artist_id="2"),
    ]
    write_run(settings, listed(11), plays)
    names = {"1": "Pips", "2": "chips & Videoclips"}
    same = {"pips": band, "chips": band, "videoclips": band, "chips videoclips": band}
    load_all(conn, settings, Catalog(artist_names=names, same=same))
    credited = rows(
        conn,
        "select t.key, a.name from tracks t join track_artists c on c.track_id = t.id"
        " join artists a on a.id = c.artist_id order by 1",
    )
    assert credited == [("a", band), ("b", band)]
    assert rows(conn, "select count(*) from artists") == [(1,)]


@pytest.mark.usefixtures("migrated_env")
def test_namesakes_become_one_artist_unless_musicbrainz_tells_them_apart(
    conn: psycopg.Connection, settings: Settings
) -> None:
    found = listed(11)
    JsonStore(settings.listings_dir / SLUG).write(EPISODES, [found])
    write_run(
        settings,
        found,
        [
            released("a", "Ekatarina Velika", "Zemlja", apple_artist_id="1"),
            released("b", "Ekatarina Velika", "Krug", apple_artist_id="2"),
            released("c", "Bob Marley", "Redemption Song", apple_artist_id="3"),
            released("d", "Bob Marley", "Stand-Up", apple_artist_id="4"),
        ],
    )
    names = {"1": "Ekatarina Velika", "2": "Ekatarina Velika", "3": "Bob Marley", "4": "Bob Marley"}

    def by(mbid: str, name: str) -> SongFacts:
        return SongFacts(artists=(ArtistFacts(name=name, ids={"musicbrainz": mbid}),))

    facts = KnownFacts(
        songs={
            "b": by("ekv", "Ekatarina Velika"),
            "c": by("reggae", "Bob Marley"),
            "d": by("comedian", "Bob Marley"),
        }
    )
    for _ in range(2):
        load_all(conn, settings, Catalog(artist_names=names), facts)
        credited = rows(
            conn,
            "select a.name, a.slug, string_agg(t.key, ',' order by t.key) from artists a"
            " join track_artists c on c.artist_id = a.id join tracks t on t.id = c.track_id"
            " group by a.id order by 2",
        )
        assert credited == [
            ("Bob Marley", "bob-marley", "c"),
            ("Bob Marley", "bob-marley-2", "d"),
            ("Ekatarina Velika", "ekatarina-velika", "a,b"),
        ]
    known = "select external_id from artist_external_ids where provider = 'musicbrainz' order by 1"
    assert rows(conn, known) == [("comedian",), ("ekv",), ("reggae",)]
    assert same_named_artists(conn, MUSICBRAINZ) == [
        ("Bob Marley", "bob-marley", "reggae", 1),
        ("Bob Marley", "bob-marley-2", "comedian", 1),
    ]
    listing = CliRunner().invoke(app, ["namesakes"], terminal_width=200)
    assert listing.exit_code == 0, listing.output
    assert "Artists sharing a name: 2" in listing.output
    assert "bob-marley-2" in listing.output
    loaded = dump(conn)
    load_all(conn, settings, Catalog(artist_names=names), keep_facts=True)
    assert dump(conn) == loaded


@pytest.mark.parametrize("country", ["US", None])
def test_a_load_keeping_facts_leaves_apart_namesakes_one_of_which_lost_its_id(
    conn: psycopg.Connection, settings: Settings, country: str | None
) -> None:
    write_run(
        settings,
        listed(11),
        [
            released("c", "Robert Nesta", "Exodus", apple_artist_id="3"),
            released("a", "Bob Marley", "Redemption Song", apple_artist_id="1"),
            released("b", "Bob Marley", "Stand-Up", apple_artist_id="2"),
        ],
    )
    names = {"1": "Bob Marley", "2": "Bob Marley", "3": "Robert Nesta"}
    reggae = ArtistFacts(name="Bob Marley", ids={"musicbrainz": "reggae"}, country="JM")
    comedian = ArtistFacts(name="Bob Marley", ids={"musicbrainz": "comedian"}, country=country)
    facts = KnownFacts(
        songs={
            "a": SongFacts(artists=(reggae,)),
            "b": SongFacts(artists=(comedian,)),
            "c": SongFacts(artists=(comedian,)),
        }
    )
    load_all(conn, settings, Catalog(artist_names=names), facts)
    marleys = "select count(*) from artists where name = 'Bob Marley'"
    assert rows(conn, marleys) == [(2,)]
    # Robert Nesta, loaded first, holds the comedian's id, so that Bob Marley stores none.
    held = "select count(*) from artist_external_ids where external_id = 'comedian'"
    assert rows(conn, held) == [(1,)]
    loaded = dump(conn)
    load_all(conn, settings, Catalog(artist_names=names), keep_facts=True)
    assert rows(conn, marleys) == [(2,)]
    assert dump(conn) == loaded


def test_ids_from_other_services_live_beside_the_song(
    conn: psycopg.Connection, settings: Settings
) -> None:
    ids = {"apple_track_id": "11", "apple_album_id": "22", "apple_artist_id": "33"}
    write_run(settings, listed(11), [released("a", "Artist", "Song", **ids)])
    load_all(conn, settings)
    columns = rows(
        conn,
        "select column_name from information_schema.columns"
        " where table_name in ('tracks', 'artists') and column_name like '%apple%'",
    )
    assert columns == []
    linked = rows(conn, "select provider, kind, external_id from track_external_ids order by 2")
    assert linked == [("apple_music", "album", "22"), ("apple_music", "track", "11")]


def test_every_load_rekeys_versions_from_the_stored_lead_credit(
    conn: psycopg.Connection, settings: Settings
) -> None:
    write_run(
        settings,
        listed(11),
        [
            released("a", "Queen", "Somebody To Love"),
            released("b", "Queen", "Somebody To Love (Live)"),
        ],
    )
    load_all(conn, settings)
    conn.execute("update tracks set version_key = 'stale'")
    conn.execute(
        "insert into tracks (key, title, artist, recording, song_key)"
        " values ('kept', 'Somebody To Love - 2011 Remaster', 'Queen + Choir', 'name:x', 'x')"
    )
    conn.execute(
        "insert into track_artists (track_id, artist_id, position)"
        " select t.id, a.id, 1 from tracks t, artists a where t.key = 'kept'"
    )
    load_all(conn, settings)
    versions = "select key, version_key from tracks order by key"
    assert rows(conn, versions) == [
        ("a", "queen|somebody to love"),
        ("b", "queen|somebody to love"),
        ("kept", "queen|somebody to love"),
    ]


def test_details_fetched_later_and_from_other_versions_are_added(
    conn: psycopg.Connection, settings: Settings
) -> None:
    write_run(settings, listed(4), [play("a")])
    write_run(settings, listed(11), [released("a", "Artist", "Song a", genre="Rock")])
    fresh = play("a").track.model_copy(update={"cover_url": "https://img", "genre": "Pop"})
    load_all(conn, settings, Catalog(details={"a": fresh}))
    assert rows(conn, "select genre, cover_url from tracks") == [("Rock", "https://img")]


def test_artwork_and_read_only_access(conn: psycopg.Connection, settings: Settings) -> None:
    pictured = listed(11).model_copy(update={"image_url": "https://img/ep.jpg"})
    JsonStore(settings.listings_dir / SLUG).write(EPISODES, [pictured])
    load_all(conn, settings)
    assert rows(conn, "select image_url from events") == [("https://img/ep.jpg",)]
    unreadable = rows(
        conn,
        "select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace"
        " where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')"
        " and not has_table_privilege('audio_scraper_reader', c.oid, 'select')"
        " order by c.relname",
    )
    assert unreadable == [("concert_marks",), ("favorites",)]
    writable = "select has_table_privilege('audio_scraper_reader', 'detections', 'insert')"
    assert rows(conn, writable) == [(False,)]


def test_an_episode_source_never_holds_the_colon_its_favorite_splits_on(
    conn: psycopg.Connection, settings: Settings
) -> None:
    write_run(settings, listed(11), [released("a", "Queen", "Somebody To Love")])
    load_all(conn, settings)
    with pytest.raises(psycopg.errors.CheckViolation):
        conn.execute("update events set source = 'a:b' where kind = 'radio'")


@pytest.mark.usefixtures("empty_env")
def test_load_command_fetches_missing_details_first(
    database_url: str, settings: Settings, monkeypatch
) -> None:
    write_run(settings, listed(11), [released("shazam:1", "Artist", "Song", apple_artist_id="9")])
    found = released("shazam:1", "Artist", "Song", genre="Jazz").track
    asked = NoFacts()

    @asynccontextmanager
    async def fake_catalog(
        _: Settings, _store: JsonStore, _chosen: Mapping[str, str]
    ) -> AsyncGenerator[tuple[FakeDetails, FakeArtists, FactSources]]:
        # The schema is migrated, and the load lock free, while details are fetched.
        with psycopg.connect(database_url) as conn:
            assert rows(conn, "select to_regclass('recording_countries') is not null") == [(True,)]
            assert rows(conn, f"select pg_try_advisory_lock({LOAD_LOCK})") == [(True,)]
            conn.execute(f"select pg_advisory_unlock({LOAD_LOCK})")
        sources = FactSources(songs=asked, artists=asked, images=asked, countries=asked)
        yield FakeDetails({"shazam:1": found}), FakeArtists({"9": "Named"}), sources

    monkeypatch.setattr(catalog_service, "open_catalog", fake_catalog)
    result = CliRunner().invoke(app, ["load"])
    assert result.exit_code == 0, result.output
    assert [(song.key, song.genre) for song in asked.songs] == [("shazam:1", "Jazz")]
    assert (asked.names, asked.pictured) == (["Named"], [])
    with psycopg.connect(database_url) as conn:
        assert rows(conn, "select genre from tracks") == [("Jazz",)]
        assert rows(conn, "select name from artists") == [("Named",)]


def test_facts_give_artists_their_state_and_photo_and_songs_their_countries_and_cover(
    conn: psycopg.Connection, settings: Settings
) -> None:
    found = listed(11)
    JsonStore(settings.listings_dir / SLUG).write(EPISODES, [found])
    duet = "YUA018600002"
    write_run(
        settings,
        found,
        [
            released("a", "Екатарина Велика", "Song", isrc=ISRC),
            released("b", "Idem", "Duet", isrc=duet),
            released("c", "Nobody", "Unknown"),
        ],
    )

    def credited(name: str, mbid: str, country: str, **more: str) -> ArtistFacts:
        return ArtistFacts(name=name, ids={"musicbrainz": mbid, **more}, country=country)

    facts = KnownFacts(
        songs={
            "a": SongFacts(
                ids={"musicbrainz": "rec-a"},
                first_released="1986-05",
                first_released_in="YU",
                artists=(credited("Ekatarina Velika", EKV, "RS", wikidata="Q1"),),
            ),
            "b": SongFacts(
                ids={"musicbrainz": "rec-b"},
                first_released="2015",
                artists=(credited("IDEM", "idem", "HR"), credited("Guest", "guest", "GB")),
            ),
        },
        images={"wikidata:Q1": IMAGE},
        covers={"musicbrainz:rec-b": COVER},
    )
    load_all(conn, settings, facts=facts)
    loaded = dump(conn)
    again = load_all(conn, settings, facts=facts)
    assert dump(conn) == loaded
    assert again.changes.nothing
    # Idem's guest on the record isn't credited here, so only Idem counts.
    assert rows(conn, "select name, country from artists order by name") == [
        ("Idem", "HR"),
        ("Nobody", None),
        ("Екатарина Велика", "RS"),
    ]
    releases = "select key, first_released, first_released_in from tracks order by key"
    assert rows(conn, releases) == [("a", "1986-05", "YU"), ("b", "2015", None), ("c", None, None)]
    countries = """
        select t.key, rc.country, rc.former from recording_countries rc
        join tracks t on t.recording = rc.recording order by t.key, rc.country"""
    assert rows(conn, countries) == [
        ("a", "RS", False),
        ("a", "YU", True),
        ("b", "HR", False),
    ]
    external = "select provider, count(*) from artist_external_ids group by 1 order by 1"
    assert rows(conn, external) == [("musicbrainz", 2), ("wikidata", 1)]
    photos = """
        select a.name, i.url, i.kind, i.author, i.licence from artist_images i
        join artists a on a.id = i.artist_id"""
    assert rows(conn, photos) == [
        ("Екатарина Велика", IMAGE.url, "photo", "Ana & Bo", "CC BY-SA 3.0")
    ]
    covers = """
        select t.key, c.url, c.source from recording_covers c
        join tracks t on t.recording = c.recording"""
    assert rows(conn, covers) == [("b", COVER.url, "coverartarchive")]
    load_all(conn, settings, keep_facts=True)
    assert dump(conn) == loaded
    load_all(conn, settings, facts=KnownFacts(songs=facts.songs))
    assert rows(conn, photos) == []
    assert rows(conn, covers) == []


def test_a_corrected_musicbrainz_id_replaces_the_old_one_on_reload(
    conn: psycopg.Connection, settings: Settings
) -> None:
    write_run(settings, listed(11), [released("a", "Azra", "Balkan", apple_artist_id="1")])
    names = {"1": "Azra"}

    def facts(mbid: str, recording: str) -> KnownFacts:
        azra = ArtistFacts(name="Azra", ids={"musicbrainz": mbid, "wikidata": f"Q-{mbid}"})
        return KnownFacts(songs={"a": SongFacts(ids={"musicbrainz": recording}, artists=(azra,))})

    load_all(conn, settings, Catalog(artist_names=names), facts("wrong", "rec-wrong"))
    for _ in range(2):
        load_all(conn, settings, Catalog(artist_names=names), facts("azra", "rec-azra"))
        assert rows(conn, "select provider, external_id from artist_external_ids order by 1") == [
            ("apple_music", "1"),
            ("musicbrainz", "azra"),
            ("wikidata", "Q-azra"),
        ]
        assert rows(
            conn, "select external_id from track_external_ids where provider = 'musicbrainz'"
        ) == [("rec-azra",)]


def test_an_outside_artist_matched_by_name_is_not_also_taken_by_place(
    conn: psycopg.Connection, settings: Settings
) -> None:
    write_run(settings, listed(11), [released("a", "Foo & Baz", "Song", apple_artist_id="1")])
    theirs = (
        ArtistFacts(name="Баз", ids={"musicbrainz": "baz"}, country="RS"),
        ArtistFacts(name="Foo", ids={"musicbrainz": "foo"}, country="GB"),
    )
    load_all(
        conn,
        settings,
        Catalog(artist_names={"1": "Foo"}),
        KnownFacts(songs={"a": SongFacts(artists=theirs)}),
    )
    assert rows(conn, "select name, country from artists order by name") == [
        ("Baz", None),
        ("Foo", "GB"),
    ]


def test_an_artist_named_otherwise_in_the_same_script_is_not_taken_by_place(
    conn: psycopg.Connection, settings: Settings
) -> None:
    played = released("a", "Adrian Younge & CeeLo Green", "Questions", apple_artist_id="1")
    write_run(settings, listed(11), [played])
    # His duo, credited on the record in his place.
    theirs = (
        ArtistFacts(name="The Midnight Hour", ids={"musicbrainz": "duo"}, country="US"),
        ArtistFacts(name="CeeLo Green", ids={"musicbrainz": "ceelo"}, country="US"),
    )
    load_all(
        conn,
        settings,
        Catalog(artist_names={"1": "Adrian Younge"}),
        KnownFacts(songs={"a": SongFacts(artists=theirs)}),
    )
    assert rows(conn, "select name, country from artists order by name") == [
        ("Adrian Younge", None),
        ("CeeLo Green", "US"),
    ]


def test_an_artist_named_much_alike_is_taken_by_place(
    conn: psycopg.Connection, settings: Settings
) -> None:
    write_run(
        settings, listed(11), [released("a", "Kae Tempest & Guest", "Song", apple_artist_id="1")]
    )
    theirs = (
        ArtistFacts(name="Kate Tempest", ids={"musicbrainz": "kt"}, country="GB"),
        ArtistFacts(name="Guest", ids={"musicbrainz": "guest"}, country="US"),
    )
    load_all(
        conn,
        settings,
        Catalog(artist_names={"1": "Kae Tempest"}),
        KnownFacts(songs={"a": SongFacts(artists=theirs)}),
    )
    assert rows(conn, "select name, country from artists order by name") == [
        ("Guest", "US"),
        ("Kae Tempest", "GB"),
    ]


def test_an_outside_artist_spelled_otherwise_is_still_matched_by_name(
    conn: psycopg.Connection, settings: Settings
) -> None:
    write_run(settings, listed(11), [released("a", "Ricchi & Poveri", "Song")])
    theirs = (
        ArtistFacts(name="Ricchi e Poveri", ids={"musicbrainz": "rp"}, country="IT"),
        ArtistFacts(name="Guest", ids={"musicbrainz": "guest"}, country="GB"),
    )
    load_all(conn, settings, facts=KnownFacts(songs={"a": SongFacts(artists=theirs)}))
    assert rows(conn, "select name, country from artists") == [("Ricchi & Poveri", "IT")]


@pytest.mark.usefixtures("migrated_env")
def test_a_place_from_another_source_fills_only_a_country_the_facts_leave_out(
    conn: psycopg.Connection, settings: Settings
) -> None:
    write_run(
        settings,
        listed(11),
        [
            released("a", "Laki pingvini", "Muška suza"),
            released("b", "Azra", "Balkan"),
            released("c", "Kojoti", "Trese"),
        ],
    )

    def by(name: str, item: str, country: str | None = None) -> SongFacts:
        ids = {"musicbrainz": name, "wikidata": item}
        return SongFacts(
            first_released="1984", artists=(ArtistFacts(name=name, ids=ids, country=country),)
        )

    facts = KnownFacts(
        songs={
            "a": by("Laki pingvini", "Q1"),
            "b": by("Azra", "Q2", country="HR"),
            "c": by("Kojoti", "Q3"),
        },
        countries={"kojoti": "SI"},
        places={"wikidata:Q1": "RS", "wikidata:Q2": "RS", "wikidata:Q3": "RS"},
    )
    load_all(conn, settings, facts=facts)
    assert rows(conn, "select name, country from artists order by name") == [
        ("Azra", "HR"),
        ("Kojoti", "SI"),
        ("Laki pingvini", "RS"),
    ]
    countries = """
        select t.key, rc.country from recording_countries rc
        join tracks t on t.recording = rc.recording order by 1, 2"""
    assert ("a", "YU") in rows(conn, countries)


def test_an_artist_named_only_on_other_songs_takes_the_facts_they_give_it(
    conn: psycopg.Connection, settings: Settings
) -> None:
    write_run(
        settings,
        listed(11),
        [
            released("a", "Bobby Bland", "Let's Get Together"),
            released("b", "Bobby Blue Bland", "Ain't No Love"),
            released("c", "Pips", "One"),
            released("d", "Pips & Moe", "Two"),
            released("e", "Pips & Joe", "Three"),
        ],
    )

    def by(*artists: tuple[str, str, str]) -> SongFacts:
        named = tuple(
            ArtistFacts(name=name, ids={"musicbrainz": mbid}, country=country)
            for name, mbid, country in artists
        )
        return SongFacts(first_released="1970", artists=named)

    facts = KnownFacts(
        songs={
            "b": by(("Bobby Bland", "mb-bland", "US")),
            # Two producers called Pips: the name alone can't say which one ours is.
            "d": by(("Pips", "mb-pips-1", "GB"), ("Moe", "mb-moe", "GB")),
            "e": by(("Pips", "mb-pips-2", "US"), ("Joe", "mb-joe", "US")),
        }
    )
    load_all(conn, settings, facts=facts)
    countries = rows(
        conn, "select name, country from artists where name in ('Bobby Bland', 'Pips')"
    )
    assert sorted(countries) == [("Bobby Bland", "US"), ("Pips", None)]


@pytest.mark.usefixtures("migrated_env")
def test_countries_set_by_hand_win_and_the_artists_still_without_one_are_listed(
    conn: psycopg.Connection, settings: Settings
) -> None:
    write_run(
        settings,
        listed(11),
        [
            released("a", "Azra", "Balkan"),
            released("b", "Kojoti", "Trese"),
            released("c", "Nobody", "Unknown"),
            released("d", "Placeless", "Nowhere"),
            released("e", "Nobody", "Again"),
        ],
    )
    azra = ArtistFacts(name="Azra", ids={"musicbrainz": "azra"}, country="RS")
    placeless = ArtistFacts(name="Placeless", ids={"musicbrainz": "placeless"})
    facts = KnownFacts(
        songs={
            "a": SongFacts(first_released="1985", artists=(azra,)),
            "d": SongFacts(artists=(placeless,)),
        },
        countries={"azra": "HR", "kojoti": "HR"},
        # Set by hand as a band of two states.
        also_in={"azra": ("RS",)},
    )
    load_all(conn, settings, facts=facts)
    assert rows(conn, "select name, country from artists order by name") == [
        ("Azra", "HR"),
        ("Kojoti", "HR"),
        ("Nobody", None),
        ("Placeless", None),
    ]
    countries = """
        select t.key, rc.country from recording_countries rc
        join tracks t on t.recording = rc.recording order by 1, 2"""
    assert rows(conn, countries) == [("a", "HR"), ("a", "RS"), ("a", "YU"), ("b", "HR")]
    azra_countries = """
        select ac.country from artist_countries ac join artists a on a.id = ac.artist_id
        where a.name = 'Azra' order by 1"""
    assert rows(conn, azra_countries) == [("HR",), ("RS",), ("YU",)]
    result = CliRunner().invoke(app, ["no-country"], terminal_width=200)
    assert result.exit_code == 0, result.output
    listed_rows = [
        line for line in result.output.splitlines() if "Nobody" in line or "Placeless" in line
    ]
    assert [line.split() for line in listed_rows] == [
        ["│", "Nobody", "│", "2", "│", "not", "matched", "│"],
        ["│", "Placeless", "│", "1", "│", "placeless", "│"],
    ]
    everyone = {"azra": "HR", "kojoti": "HR", "nobody": "GB", "placeless": "US"}
    load_all(conn, settings, facts=KnownFacts(countries=everyone))
    result = CliRunner().invoke(app, ["no-country"])
    assert result.output.strip() == "Every artist has a country."


@pytest.mark.usefixtures("migrated_env")
def test_artists_without_a_country_are_listed_by_their_names_as_written(
    conn: psycopg.Connection, settings: Settings
) -> None:
    write_run(settings, listed(11), [released("a", "[/x] Band [bold]", "Song")])
    load_all(conn, settings, facts=KnownFacts())
    result = CliRunner().invoke(app, ["no-country"], terminal_width=200)
    assert result.exit_code == 0, result.output
    assert "[/x] Band [bold]" in result.output


def test_artists_and_songs_get_addresses_from_their_names_numbered_when_shared(
    conn: psycopg.Connection, settings: Settings
) -> None:
    found = listed(11)
    JsonStore(settings.listings_dir / SLUG).write(EPISODES, [found])
    write_run(
        settings,
        found,
        [
            released("a", "Otis Redding", "Respect", isrc="USAT21200001"),
            released("b", "Otis Redding", "Respect", isrc="USAT21200002"),
            released("c", "Цеца", "Кукавица"),
        ],
    )
    load_all(conn, settings)
    load_all(conn, settings)
    assert rows(conn, "select slug from artists order by slug") == [("otis-redding",), ("цеца",)]
    assert rows(conn, "select slug from recording_slugs order by slug") == [
        ("otis-redding-respect",),
        ("otis-redding-respect-2",),
        ("цеца-кукавица",),
    ]


def test_addresses_stay_when_an_earlier_sorting_namesake_arrives_or_a_name_changes(
    conn: psycopg.Connection, settings: Settings
) -> None:
    def by(mbid: str) -> SongFacts:
        return SongFacts(artists=(ArtistFacts(name="Azra", ids={"musicbrainz": mbid}),))

    facts = KnownFacts(songs={"a": by("azra-1"), "b": by("azra-2")})
    names = {"1": "Azra", "2": "Azra"}
    write_run(
        settings,
        listed(11),
        [released("b", "Azra", "Balkan", isrc="YUA018000002", apple_artist_id="2")],
    )
    load_all(conn, settings, Catalog(artist_names=names), facts)
    write_run(
        settings,
        listed(4),
        [released("a", "Azra", "Balkan", isrc="YUA018000001", apple_artist_id="1")],
    )
    artists = "select key, slug from artists order by key"
    songs = "select recording, slug from recording_slugs order by recording"
    for _ in range(2):
        load_all(conn, settings, Catalog(artist_names=names), facts)
        assert rows(conn, artists) == [("apple:1", "azra-2"), ("apple:2", "azra")]
        assert rows(conn, songs) == [
            ("isrc:YUA018000001", "azra-balkan-2"),
            ("isrc:YUA018000002", "azra-balkan"),
        ]
    renamed = {"1": "Azra", "2": "Azra Band"}
    load_all(conn, settings, Catalog(artist_names=renamed), facts)
    assert rows(conn, "select name, slug from artists order by key") == [
        ("Azra", "azra-2"),
        ("Azra Band", "azra"),
    ]


ARTIST_SLUGS = "select key, slug from artists order by key"


RETIRED = "select kind, slug, was from retired_slugs order by kind, slug"


def azra(mbid: str) -> SongFacts:
    return SongFacts(artists=(ArtistFacts(name="Azra", ids={"musicbrainz": mbid}),))


def test_an_artist_merged_into_a_new_one_hands_it_its_address(
    conn: psycopg.Connection, settings: Settings
) -> None:
    names = {"1": "Azra", "2": "Azra"}
    write_run(settings, listed(11), [released("b", "Azra", "Balkan", apple_artist_id="2")])
    load_all(conn, settings, Catalog(artist_names=names))
    assert rows(conn, ARTIST_SLUGS) == [("apple:2", "azra")]
    write_run(settings, listed(4), [released("a", "Azra", "Krivo", apple_artist_id="1")])
    facts = KnownFacts(songs={"a": azra("azra-1")})
    load_all(conn, settings, Catalog(artist_names=names), facts)
    assert rows(conn, ARTIST_SLUGS) == [("apple:1", "azra")]
    assert rows(conn, RETIRED) == []
    loaded = dump(conn)
    load_all(conn, settings, Catalog(artist_names=names), facts)
    load_all(conn, settings, Catalog(artist_names=names), keep_facts=True)
    assert dump(conn) == loaded


def test_a_gone_artists_address_is_never_given_to_another_but_comes_back_to_it(
    conn: psycopg.Connection, settings: Settings
) -> None:
    names = {"1": "Azra", "2": "Azra", "3": "Azra"}
    write_run(
        settings,
        listed(11),
        [
            released("a", "Azra", "Krivo", apple_artist_id="1"),
            released("b", "Azra", "Balkan", apple_artist_id="2"),
        ],
    )
    apart = KnownFacts(songs={"a": azra("azra-1"), "b": azra("azra-2")})
    load_all(conn, settings, Catalog(artist_names=names), apart)
    assert rows(conn, ARTIST_SLUGS) == [("apple:1", "azra"), ("apple:2", "azra-2")]
    # "Azra 2" spells out the gone artist's address, so takes the next one.
    write_run(settings, listed(4), [released("c", "Azra 2", "Lena", apple_artist_id="3")])
    names["3"] = "Azra 2"
    one = KnownFacts(songs={"a": azra("azra-1"), "b": azra("azra-1")})
    for _ in range(2):
        load_all(conn, settings, Catalog(artist_names=names), one)
        assert rows(conn, ARTIST_SLUGS) == [("apple:1", "azra"), ("apple:3", "azra-2-2")]
        assert rows(conn, RETIRED) == [("artist", "azra-2", "apple:2")]
    load_all(conn, settings, Catalog(artist_names=names), apart)
    assert rows(conn, ARTIST_SLUGS) == [
        ("apple:1", "azra"),
        ("apple:2", "azra-2"),
        ("apple:3", "azra-2-2"),
    ]


def test_a_song_keeps_its_address_when_its_recording_changes_and_a_gone_one_stays_taken(
    conn: psycopg.Connection, settings: Settings
) -> None:
    songs = "select recording, slug from recording_slugs order by slug"
    found = listed(11)
    write_run(
        settings,
        found,
        [
            released("a", "Otis Redding", "Respect"),
            released("b", "Otis Redding", "Shake", isrc="USAT21200002"),
            released("c", "Otis Redding", "Shake", isrc="USAT21200003"),
        ],
    )
    load_all(conn, settings)
    assert rows(conn, songs) == [
        ("name:otis redding|respect", "otis-redding-respect"),
        ("isrc:USAT21200002", "otis-redding-shake"),
        ("isrc:USAT21200003", "otis-redding-shake-2"),
    ]
    write_run(
        settings,
        found,
        [
            released("a", "Otis Redding", "Respect", isrc="USAT21200001"),
            released("b", "Otis Redding", "Shake", isrc="USAT21200002"),
            released("c", "Otis Redding", "Shake", isrc="USAT21200002"),
            released("d", "Otis Redding", "Shake", isrc="USAT21200004"),
        ],
    )
    for _ in range(2):
        load_all(conn, settings)
        assert rows(conn, songs) == [
            ("isrc:USAT21200001", "otis-redding-respect"),
            ("isrc:USAT21200002", "otis-redding-shake"),
            ("isrc:USAT21200004", "otis-redding-shake-3"),
        ]
        assert rows(conn, RETIRED) == [("song", "otis-redding-shake-2", "isrc:USAT21200003")]


def test_a_load_keeping_facts_merges_artists_a_rename_made_namesakes(
    conn: psycopg.Connection, settings: Settings
) -> None:
    write_run(
        settings,
        listed(11),
        [
            released("a", "Azra", "Krivo", apple_artist_id="1"),
            released("b", "Azra Band", "Balkan", apple_artist_id="2"),
        ],
    )
    load_all(conn, settings, Catalog(artist_names={"1": "Azra", "2": "Azra Band"}))
    assert rows(conn, ARTIST_SLUGS) == [("apple:1", "azra"), ("apple:2", "azra-band")]
    renamed = Catalog(artist_names={"1": "Azra", "2": "Azra"})
    credited = (
        "select a.key, a.slug, string_agg(t.key, ',' order by t.key) from artists a"
        " join track_artists c on c.artist_id = a.id join tracks t on t.id = c.track_id"
        " group by a.id"
    )
    for _ in range(2):
        load_all(conn, settings, renamed, keep_facts=True)
        assert rows(conn, credited) == [("apple:1", "azra", "a,b")]
        assert rows(conn, RETIRED) == [("artist", "azra-band", "apple:2")]


def test_an_artist_whose_songs_all_move_to_a_new_apple_id_keeps_its_address(
    conn: psycopg.Connection, settings: Settings
) -> None:
    found = listed(11)
    write_run(settings, found, [released("a", "Foo", "Bar", apple_artist_id="1")])
    load_all(conn, settings, Catalog(artist_names={"1": "Foo"}))
    assert rows(conn, ARTIST_SLUGS) == [("apple:1", "foo")]
    write_run(settings, found, [released("a", "Foo", "Bar", apple_artist_id="2")])
    moved = Catalog(artist_names={"2": "Foo"})
    load_all(conn, settings, moved)
    assert rows(conn, ARTIST_SLUGS) == [("apple:2", "foo")]
    assert rows(conn, RETIRED) == []
    loaded = dump(conn)
    load_all(conn, settings, moved)
    assert dump(conn) == loaded


def test_a_namesake_new_on_other_songs_does_not_get_a_gone_artists_address(
    conn: psycopg.Connection, settings: Settings
) -> None:
    first = listed(11)
    write_run(settings, first, [released("a", "Foo", "Bar", apple_artist_id="1")])
    load_all(conn, settings, Catalog(artist_names={"1": "Foo"}))
    assert rows(conn, ARTIST_SLUGS) == [("apple:1", "foo")]
    write_run(settings, first, [released("a", "Baz", "Bar", apple_artist_id="3")])
    write_run(settings, listed(12), [released("c", "Foo", "Qux", apple_artist_id="9")])
    other_foo = Catalog(artist_names={"3": "Baz", "9": "Foo"})
    load_all(conn, settings, other_foo)
    assert rows(conn, ARTIST_SLUGS) == [("apple:3", "baz"), ("apple:9", "foo-2")]
    assert rows(conn, RETIRED) == [("artist", "foo", "apple:1")]
    loaded = dump(conn)
    load_all(conn, settings, other_foo)
    assert dump(conn) == loaded


def test_a_merge_survivor_takes_back_its_own_address_and_retires_the_merged_ones(
    conn: psycopg.Connection, settings: Settings
) -> None:
    names = {"1": "Azra", "2": "Azra"}
    write_run(
        settings,
        listed(11),
        [
            released("a", "Azra", "Krivo", apple_artist_id="1"),
            released("b", "Azra", "Balkan", apple_artist_id="2"),
        ],
    )
    catalog = Catalog(artist_names=names)
    load_all(conn, settings, catalog, KnownFacts(songs={"a": azra("azra-1"), "b": azra("azra-2")}))
    load_all(conn, settings, catalog, KnownFacts(songs={"a": azra("azra-1"), "b": azra("azra-1")}))
    assert rows(conn, RETIRED) == [("artist", "azra-2", "apple:2")]
    only_b_known = KnownFacts(songs={"b": azra("azra-2")})
    for _ in range(2):
        load_all(conn, settings, catalog, only_b_known)
        assert rows(conn, ARTIST_SLUGS) == [("apple:2", "azra-2")]
        assert rows(conn, RETIRED) == [
            ("artist", "azra", "apple:1"),
            ("artist", "azra-2", "apple:2"),
        ]


def test_a_recording_that_comes_back_takes_its_own_address_over_the_one_it_replaces(
    conn: psycopg.Connection, settings: Settings
) -> None:
    songs = "select recording, slug from recording_slugs order by slug"
    found = listed(11)

    def load_isrcs(a: str, c: str) -> None:
        write_run(
            settings,
            found,
            [
                released("a", "Otis Redding", "Shake", isrc=a),
                released("c", "Otis Redding", "Shake", isrc=c),
            ],
        )
        load_all(conn, settings)

    load_isrcs("USAT21200001", "USAT21200003")
    assert rows(conn, songs) == [
        ("isrc:USAT21200001", "otis-redding-shake"),
        ("isrc:USAT21200003", "otis-redding-shake-2"),
    ]
    load_isrcs("USAT21200001", "USAT21200001")
    assert rows(conn, RETIRED) == [("song", "otis-redding-shake-2", "isrc:USAT21200003")]
    for _ in range(2):
        load_isrcs("USAT21200003", "USAT21200003")
        assert rows(conn, songs) == [("isrc:USAT21200003", "otis-redding-shake-2")]
        assert rows(conn, RETIRED) == [
            ("song", "otis-redding-shake", "isrc:USAT21200001"),
            ("song", "otis-redding-shake-2", "isrc:USAT21200003"),
        ]


def test_artists_get_former_states_they_began_or_released_songs_in(
    conn: psycopg.Connection, settings: Settings
) -> None:
    found = listed(11)
    JsonStore(settings.listings_dir / SLUG).write(EPISODES, [found])
    write_run(
        settings,
        found,
        [
            released("a", "Azra", "Balkan", isrc="YUA018000001"),
            released("b", "Balašević", "Song", isrc="YUA018500001"),
            released("c", "Idem", "New", isrc="HRA012000001"),
            released("d", "Balašević & Sting", "Duet", isrc="YUA018800001", apple_artist_id="1"),
        ],
    )

    def song(released: str, *artists: ArtistFacts) -> SongFacts:
        return SongFacts(first_released=released, artists=artists)

    azra = ArtistFacts(name="Azra", ids={"musicbrainz": "azra"}, country="HR", began="1977")
    facts = KnownFacts(
        # Azra's song isn't known, so only the year Azra formed tells it was Yugoslav.
        songs={
            "b": song("1985", ArtistFacts(name="Balašević", country="RS")),
            "c": song("2020", ArtistFacts(name="Idem", country="HR", began="2010")),
            # A guest from elsewhere takes no former state of the song's.
            "d": song(
                "1988",
                ArtistFacts(name="Balašević", country="RS"),
                ArtistFacts(name="Sting", country="GB"),
            ),
        },
        artists={"azra": azra},
    )
    load_all(conn, settings, Catalog(artist_names={"1": "Balašević"}), facts=facts)
    countries = """
        select a.name, ac.country, ac.former from artist_countries ac
        join artists a on a.id = ac.artist_id order by a.name, ac.former, ac.country"""
    assert rows(conn, countries) == [
        ("Azra", "HR", False),
        ("Azra", "YU", True),
        ("Balašević", "RS", False),
        ("Balašević", "YU", True),
        ("Idem", "HR", False),
        ("Sting", "GB", False),
    ]
    ids = "select external_id from artist_external_ids where provider = 'musicbrainz'"
    assert rows(conn, ids) == [("azra",)]


def test_a_run_the_database_rejects_is_skipped_and_the_rest_lands(
    conn: psycopg.Connection, settings: Settings, caplog: pytest.LogCaptureFixture
) -> None:
    rejected, later = listed(11), listed(4)
    JsonStore(settings.listings_dir / SLUG).write(EPISODES, [rejected, later])
    write_run(settings, rejected, [play("a"), play("bad", 120, title="Null \x00 byte")])
    write_run(settings, later, [play("a")])
    summary = load_all(conn, settings)
    assert (summary.plays, summary.skipped) == (1, 1)
    assert [r.message for r in caplog.records if r.levelname == "WARNING"] == ["run_load_failed"]
    assert rows(conn, "select t.key from detections p join tracks t on t.id = p.track_id") == [
        ("a",)
    ]
    assert rows(conn, "select count(*) from analysis_runs") == [(1,)]


def test_a_run_postgres_itself_rejects_keeps_the_plays_it_had(
    conn: psycopg.Connection, settings: Settings
) -> None:
    found = listed(11)
    JsonStore(settings.listings_dir / SLUG).write(EPISODES, [found])
    write_run(settings, found, [play("a"), play("b", 120)])
    load_all(conn, settings)
    write_run(settings, found, [play("a"), play("c", 120).model_copy(update={"hits": 0})])
    summary = load_all(conn, settings)
    assert (summary.analysed, summary.skipped) == (0, 1)
    played = "select t.key from detections p join tracks t on t.id = p.track_id order by p.start_s"
    assert rows(conn, played) == [("a",), ("b",)]


def test_any_other_database_error_rolls_back_the_whole_load(
    conn: psycopg.Connection, migrated_url: str, settings: Settings
) -> None:
    found = listed(11)
    JsonStore(settings.listings_dir / SLUG).write(EPISODES, [found])
    write_run(settings, found, [play("a")])
    conn.execute("set lock_timeout = '200ms'")
    with psycopg.connect(migrated_url) as other, other.transaction():
        # Only a run's own savepoint writes credits, so the load fails after writing others.
        other.execute("lock table track_artists in access exclusive mode")
        with pytest.raises(psycopg.errors.LockNotAvailable):
            load_all(conn, settings)
    assert rows(conn, "select count(*) from series") == [(0,)]
    assert rows(conn, "select count(*) from events") == [(0,)]
    assert rows(conn, "select count(*) from tracks") == [(0,)]


def test_loads_take_turns_and_a_failed_one_frees_the_lock(
    conn: psycopg.Connection, migrated_url: str
) -> None:
    with psycopg.connect(migrated_url, autocommit=True) as other:
        with exclusive_load(conn):
            assert rows(other, f"select pg_try_advisory_lock({LOAD_LOCK})") == [(False,)]
        with pytest.raises(RuntimeError), exclusive_load(conn):
            raise RuntimeError
        assert rows(other, f"select pg_try_advisory_lock({LOAD_LOCK})") == [(True,)]


def test_a_song_no_longer_played_keeps_its_track(
    conn: psycopg.Connection, settings: Settings
) -> None:
    found = listed(11)
    write_run(settings, found, [play("a"), play("b", 120, artist="Solo")])
    load_all(conn, settings)
    write_run(settings, found, [play("a")])
    load_all(conn, settings)
    assert rows(conn, "select key from tracks order by key") == [("a",), ("b",)]
    played = "select t.key from detections p join tracks t on t.id = p.track_id"
    assert rows(conn, played) == [("a",)]


def test_a_rejected_run_keeps_what_earlier_runs_scanned(
    conn: psycopg.Connection, settings: Settings
) -> None:
    write_run(settings, listed(11), [released("a", "Artist", "Song a", genre="Rock")])
    write_run(settings, listed(18), [play("bad", title="Null \x00 byte")])
    write_run(settings, listed(4), [play("a")])
    fresh = play("a").track.model_copy(update={"genre": "Pop"})
    load_all(conn, settings, Catalog(details={"a": fresh}))
    assert rows(conn, "select genre from tracks") == [("Rock",)]


def test_a_rejected_run_that_added_details_leaves_them_for_later_runs_to_add(
    conn: psycopg.Connection, settings: Settings
) -> None:
    write_run(settings, listed(11), [play("a")])
    rock = released("a", "Artist", "Song a", genre="Rock")
    write_run(settings, listed(18), [rock, play("bad", 120, title="Null \x00 byte")])
    write_run(settings, listed(4), [rock])
    summary = load_all(conn, settings)
    assert summary.skipped == 1
    assert rows(conn, "select key, genre from tracks") == [("a", "Rock")]


def test_a_name_only_credit_stays_apart_from_two_identified_namesakes(
    conn: psycopg.Connection, settings: Settings
) -> None:
    write_run(
        settings,
        listed(11),
        [
            released("a", "Bob Marley", "Redemption Song", apple_artist_id="1"),
            released("b", "Bob Marley", "Stand-Up", apple_artist_id="2"),
            released("c", "Bob Marley", "Unknown"),
        ],
    )
    names = {"1": "Bob Marley", "2": "Bob Marley"}

    def by(mbid: str) -> SongFacts:
        return SongFacts(artists=(ArtistFacts(name="Bob Marley", ids={"musicbrainz": mbid}),))

    facts = KnownFacts(songs={"a": by("reggae"), "b": by("comedian")})
    for _ in range(2):
        load_all(conn, settings, Catalog(artist_names=names), facts)
        credited = rows(
            conn,
            "select string_agg(t.key, ',' order by t.key),"
            " (select count(*) from artist_external_ids x where x.artist_id = a.id)"
            " from artists a join track_artists c on c.artist_id = a.id"
            " join tracks t on t.id = c.track_id group by a.id order by 1",
        )
        assert credited == [("a", 2), ("b", 2), ("c", 0)]


@pytest.mark.usefixtures("migrated_env")
def test_the_load_command_fails_when_files_are_skipped(settings: Settings) -> None:
    write_run(settings, listed(11), [play("bad", title="Null \x00 byte")])
    result = CliRunner().invoke(app, ["load", "--offline"])
    assert result.exit_code == 1, result.output
    assert "Skipped 1 damaged or rejected files" in result.output


@pytest.mark.usefixtures("migrated_env")
def test_an_offline_load_with_damaged_answers_keeps_the_facts_it_had(
    conn: psycopg.Connection, settings: Settings
) -> None:
    write_run(settings, listed(11), [released("a", "Artist", "Song")])
    load_all(conn, settings, facts=KnownFacts(songs={"a": SongFacts(first_released="1986")}))
    damaged = settings.catalog_dir / MB_RECORDINGS.filename
    damaged.parent.mkdir(parents=True)
    damaged.write_text("{")
    result = CliRunner().invoke(app, ["load", "--offline"])
    assert result.exit_code == 1, result.output
    assert "Kept song and artist facts as they were" in result.output
    assert rows(conn, "select first_released from tracks") == [("1986",)]


@respx.mock
@pytest.mark.usefixtures("migrated_env")
def test_the_load_command_fails_when_the_site_cannot_be_refreshed(monkeypatch) -> None:
    respx.post("https://site.example/api/refresh").mock(return_value=httpx.Response(401))
    monkeypatch.setenv("AUDIO_SCRAPER_SITE_URL", "https://site.example")
    monkeypatch.setenv("AUDIO_SCRAPER_SITE_REFRESH_TOKEN", "secret")
    result = CliRunner().invoke(app, ["load", "--offline"])
    assert result.exit_code == 1, result.output
    assert "Loaded 1 shows" in result.output
    assert "Could not refresh the site" in result.output


def test_a_failed_migration_keeps_the_earlier_ones_and_is_tried_again(
    database_url: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    (tmp_path / "0001_first.sql").write_text("create table first (id int);")
    (tmp_path / "0002_broken.sql").write_text("create table second (id int); select 1 / 0;")
    monkeypatch.setattr("on_air.db.migrate.MIGRATIONS", tmp_path)
    with psycopg.connect(database_url, autocommit=True) as conn:
        with pytest.raises(psycopg.errors.DivisionByZero):
            migrate(conn)
        assert rows(conn, "select name from schema_migrations") == [("0001_first.sql",)]
        assert rows(conn, "select to_regclass('second') is null") == [(True,)]
        (tmp_path / "0002_broken.sql").write_text("create table second (id int);")
        assert migrate(conn) == ["0002_broken.sql"]


@pytest.mark.usefixtures("empty_env")
def test_the_migrate_command_applies_only_what_is_missing(database_url: str) -> None:
    first = CliRunner().invoke(app, ["migrate"])
    assert first.exit_code == 0, first.output
    with psycopg.connect(database_url) as conn:
        applied = rows(conn, "select name from schema_migrations order by name")
    assert applied == sorted((s.name,) for s in MIGRATIONS.iterdir() if s.name.endswith(".sql"))
    again = CliRunner().invoke(app, ["migrate"])
    assert again.exit_code == 0, again.output
    assert "No migrations to apply." in again.output


@pytest.mark.usefixtures("empty_env")
def test_the_migrate_command_gives_up_while_a_load_holds_the_database(
    database_url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("on_air.cli.migrate.LOAD_WAIT", timedelta(milliseconds=200))
    with psycopg.connect(database_url, autocommit=True) as loading, exclusive_load(loading):
        result = CliRunner().invoke(app, ["migrate"])
        assert result.exit_code == 1, result.output
        assert "Another load kept the database busy" in result.output
        assert rows(loading, "select to_regclass('schema_migrations') is null") == [(True,)]


@pytest.mark.usefixtures("empty_env")
def test_a_load_never_migrates_a_hosted_database(
    database_url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("on_air.cli.load.is_local", lambda _conn: False)
    refused = CliRunner().invoke(app, ["load", "--offline"])
    assert refused.exit_code == 1, refused.output
    assert "still needs migrations: 0001_initial.sql" in refused.output
    with psycopg.connect(database_url) as conn:
        assert rows(conn, "select to_regclass('schema_migrations') is null") == [(True,)]
    assert CliRunner().invoke(app, ["migrate"]).exit_code == 0
    loaded = CliRunner().invoke(app, ["load", "--offline"])
    assert loaded.exit_code == 0, loaded.output


@pytest.mark.usefixtures("empty_env")
def test_code_older_than_the_database_neither_migrates_nor_loads(database_url: str) -> None:
    assert CliRunner().invoke(app, ["migrate"]).exit_code == 0
    with psycopg.connect(database_url, autocommit=True) as conn:
        conn.execute("insert into schema_migrations (name) values ('9999_from_newer_code.sql')")
    for command in (["migrate"], ["load", "--offline"]):
        refused = CliRunner().invoke(app, command)
        assert refused.exit_code == 1, refused.output
        assert "migrated by newer code (9999_from_newer_code.sql)" in refused.output


@pytest.mark.parametrize(
    ("host", "address", "local"),
    [
        ("localhost", "127.0.0.1", True),
        ("localhost", "::1", True),
        ("/var/run/postgresql", "", True),
        ("localhost", "52.1.2.3", False),
        ("ep-x.eu-central-1.aws.neon.tech", "52.1.2.3", False),
        ("db", "172.18.0.2", False),
    ],
)
def test_only_this_computers_databases_count_as_local(
    host: str, address: str, *, local: bool
) -> None:
    assert is_local_address(host, address) is local


def test_the_test_database_counts_as_local(database_url: str) -> None:
    with psycopg.connect(database_url) as conn:
        assert is_local(conn)


def apply_migrations_before(conn: psycopg.Connection, name: str) -> None:
    conn.execute("create table schema_migrations (name text primary key, applied_at timestamptz)")
    for script in sorted(MIGRATIONS.iterdir(), key=lambda script: script.name):
        if script.name.endswith(".sql") and script.name < name:
            conn.execute(script.read_bytes())
            conn.execute("insert into schema_migrations (name) values (%s)", (script.name,))


def test_tracks_saved_without_keys_get_them_played_or_not(
    database_url: str, settings: Settings
) -> None:
    with psycopg.connect(database_url, autocommit=True) as conn:
        apply_migrations_before(conn, "0005")
        conn.execute(
            "insert into tracks (key, title, artist, isrc) values"
            " ('old', 'Song', 'Đuro Ćiro', null), ('copy', 'Song', 'Đuro Ćiro', 'HRA011100001'),"
            " ('unplayed', 'Other', 'Band', null)"
        )
        conn.execute(
            "insert into episodes (source, external_id, url, title, published_at, duration_s)"
            " values ('mixcloud', '/e/', 'https://e', 'E', now(), 60)"
        )
        conn.execute(
            "insert into plays (episode_id, track_id, start_s, end_s, hits)"
            " select e.id, t.id, 0, 60, 2 from episodes e, tracks t where t.key <> 'unplayed'"
        )
        conn.execute(
            "insert into artists (key, name, name_key)"
            " values ('name:djuro ciro', 'Đuro Ćiro', 'djuro ciro')"
        )
        conn.execute(
            "insert into track_artists (track_id, artist_id, position)"
            " select t.id, a.id, 0 from tracks t, artists a where t.key = 'copy'"
        )
        assert migrate(conn) == [
            "0005_recording_required.sql",
            "0006_airings.sql",
            "0007_version_key.sql",
            "0008_unchecked_clips.sql",
            "0009_countries.sql",
            "0010_artist_images.sql",
            "0011_artist_countries.sql",
            "0012_slugs.sql",
            "0013_retired_slugs.sql",
            "0014_first_released_in.sql",
            "0015_series_and_events.sql",
            "0016_rename_to_series_and_events.sql",
            "0017_concerts.sql",
            "0018_concerts_from_band_files.sql",
            "0019_concert_marks.sql",
            "0020_favorites.sql",
            "0021_favorite_concerts.sql",
            "0022_albums.sql",
            "0023_album_song_tracks.sql",
            "0024_drop_album_song_title_key.sql",
            "0025_artist_image_kind.sql",
            "0026_recording_covers.sql",
        ]
        with pytest.raises(psycopg.errors.CheckViolation):
            conn.execute("insert into tracks (key, title, artist) values ('new', 'T', 'A')")
        load_all(conn, settings)
        keys = "select key, recording, song_key, version_key from tracks order by key"
        assert rows(conn, keys) == [
            ("copy", "isrc:HRA011100001", "djuro ciro|song", "djuro ciro|song"),
            ("old", "isrc:HRA011100001", "djuro ciro|song", ""),
            ("unplayed", "name:band|other", "band|other", ""),
        ]
        validated = "select convalidated from pg_constraint where conname = 'tracks_keys_set'"
        assert rows(conn, validated) == [(True,)]


CREDITED = """
    select a.name, c.position from track_artists c join artists a on a.id = c.artist_id
    order by c.position"""


def credited_with_names(conn: psycopg.Connection, settings: Settings) -> None:
    duet = released("shazam:1", "Azra & Guest", "Balkan", apple_artist_id="1", genre="Rock")
    write_run(
        settings,
        listed(11),
        [
            duet.model_copy(
                update={"track": duet.track.model_copy(update={"cover_url": "https://img"})}
            )
        ],
    )
    load_all(conn, settings, Catalog(artist_names={"1": "Azra"}))
    assert rows(conn, CREDITED) == [("Azra", 0), ("Guest", 1)]


@pytest.mark.usefixtures("migrated_env")
def test_artists_stay_as_loaded_when_the_saved_names_are_damaged(
    conn: psycopg.Connection, settings: Settings
) -> None:
    credited_with_names(conn, settings)
    names = settings.catalog_dir / ARTIST_NAMES.filename
    names.parent.mkdir(parents=True)
    names.write_text("{")
    result = CliRunner().invoke(app, ["load", "--offline"])
    assert result.exit_code == 1, result.output
    output = " ".join(result.output.split())
    assert "Kept the artists of 1 songs as they were" in output
    assert "a service failed or was down" not in output
    assert rows(conn, CREDITED) == [("Azra", 0), ("Guest", 1)]


@pytest.mark.usefixtures("migrated_env")
def test_artists_stay_as_loaded_when_their_names_cannot_be_fetched(
    conn: psycopg.Connection, settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    credited_with_names(conn, settings)

    @asynccontextmanager
    async def apple_down(
        _: Settings, _store: JsonStore, _chosen: Mapping[str, str]
    ) -> AsyncGenerator[tuple[FakeDetails, FakeArtists, FactSources]]:
        facts = NoFacts()
        sources = FactSources(songs=facts, artists=facts, images=facts, countries=facts)
        yield FakeDetails({}), FakeArtists({}, down=True), sources

    monkeypatch.setattr(catalog_service, "open_catalog", apple_down)
    result = CliRunner().invoke(app, ["load"])
    assert result.exit_code == 0, result.output
    output = " ".join(result.output.split())
    assert "Kept the artists of 1 songs as they were" in output
    assert "a service failed or was down" in output
    assert rows(conn, CREDITED) == [("Azra", 0), ("Guest", 1)]


def test_a_rolled_back_song_is_not_counted_as_keeping_its_artists(
    conn: psycopg.Connection, settings: Settings
) -> None:
    credited_with_names(conn, settings)
    tracks = TrackWriter(conn, Catalog())
    tracks.checkpoint()
    tracks.ids_of([released("shazam:1", "Azra & Guest", "Balkan", apple_artist_id="1").track])
    assert len(tracks.kept_credits) == 1
    tracks.roll_back()
    assert tracks.kept_credits == set()
