from datetime import UTC, date, datetime

import psycopg
import pytest
from pydantic import JsonValue
from tests.db.commands import point_commands_at
from tests.db.test_load import apply_migrations_before
from tests.factories import dump, listed, play, rows, write_run
from tests.setlists.test_fetch import MBID, setlist
from typer.testing import CliRunner

from on_air.answers import Record
from on_air.cli import app
from on_air.config import Settings
from on_air.db.load import load_all
from on_air.db.migrate import migrate
from on_air.domain.albums import Album, BandAlbums, albums_file
from on_air.domain.concerts import (
    BandConcerts,
    Concert,
    ConcertSet,
    ConcertSong,
    concerts_file,
    local_concerts_file,
    read_concerts,
)
from on_air.setlists.answers import Setlist
from on_air.setlists.convert import concert_of
from on_air.storage import JsonStore

SYNCED_AT = datetime(2026, 12, 23, tzinfo=UTC)

# Invented: no real band, venue or concert.
SONGS: list[JsonValue] = [
    {"name": "Intro", "tape": True},
    {"name": "First Song"},
    {"name": "Borrowed Tune", "cover": {"name": "Someone Else"}},
    {"name": ""},
]


def save(settings: Settings, *answers: Record) -> None:
    """The band's concerts, as a sync leaves them."""
    settings.bands_dir.mkdir(parents=True, exist_ok=True)
    (settings.bands_dir / "the-invented.toml").write_text(
        f'slug = "the-invented"\nmbid = "{MBID}"\n'
    )
    setlists = [Setlist.model_validate(raw) for raw in answers]
    JsonStore(settings.concerts_dir).write(
        concerts_file("the-invented"),
        BandConcerts(
            band="The Invented",
            mbid=MBID,
            synced_at=SYNCED_AT,
            concerts=tuple(concert_of(setlist) for setlist in setlists),
        ),
    )


def two_concerts() -> tuple[Record, Record]:
    encore: Record = {"set": [{"song": SONGS}, {"encore": 1, "song": [{"name": "New One"}]}]}
    return {**setlist(2), "sets": encore}, setlist(1, [{"name": "First Song"}])


def radio(settings: Settings) -> None:
    write_run(settings, listed(11), [play("first", artist="The Invented", title="First Song")])


SONGS_PLAYED = """
select e.external_id, s.position, s.set_number, s.title, s.artist, s.tape, t.key
from event_songs s join events e on e.id = s.event_id left join tracks t on t.id = s.track_id
order by e.external_id, s.position
"""


def test_concerts_load_with_their_places_sets_and_songs(
    conn: psycopg.Connection, settings: Settings
) -> None:
    radio(settings)
    save(settings, *two_concerts())
    summary = load_all(conn, settings)
    assert (summary.live.bands, summary.live.concerts, summary.live.played) == (1, 2, 4)
    radio_key = rows(conn, "select key from tracks where title = 'First Song'")[0][0]
    assert rows(conn, SONGS_PLAYED) == [
        ("id-1", 0, 0, "First Song", "The Invented", False, radio_key),
        ("id-2", 0, 0, "Intro", "The Invented", True, None),
        ("id-2", 1, 0, "First Song", "The Invented", False, radio_key),
        ("id-2", 2, 0, "Borrowed Tune", "Someone Else", False, "live:someone else|borrowed tune"),
        ("id-2", 3, 0, "", "The Invented", False, None),
        ("id-2", 4, 1, "New One", "The Invented", False, "live:invented|new one"),
    ]
    assert rows(
        conn,
        "select e.title, e.aired_on::text, v.name, c.name, c.country, t.name, e.day_order"
        " from events e join venues v on v.id = e.venue_id join cities c on c.id = v.city_id"
        " join tours t on t.id = e.tour_id where e.external_id = 'id-1'",
    ) == [("Hall, Town", "2024-03-01", "Hall", "Town", "HR", "Made Up Tour", 0)]
    assert rows(conn, "select number, encore from event_sets order by number, event_id") == [
        (0, None),
        (0, None),
        (1, 1),
    ]


def test_bands_stay_out_of_radio_and_its_load_summary(
    conn: psycopg.Connection, settings: Settings
) -> None:
    radio(settings)
    save(settings, *two_concerts())
    summary = load_all(conn, settings)
    assert summary.changes.shows == ("Glazbeni kurikulum Borisa Jokića",)
    assert len(summary.changes.listed) == 1
    assert rows(conn, "select count(*) from radio_events") == [(1,)]
    assert rows(conn, "select slug, kind from series order by slug") == [
        ("glazbeni-kurikulum", "radio"),
        ("the-invented", "live"),
    ]


def test_the_band_is_linked_to_its_artist(conn: psycopg.Connection, settings: Settings) -> None:
    radio(settings)
    save(settings, *two_concerts())
    load_all(conn, settings)
    assert rows(
        conn,
        "select a.name from series s join artists a on a.id = s.artist_id where s.kind = 'live'",
    ) == [("The Invented",)]


def test_loading_again_changes_nothing(conn: psycopg.Connection, settings: Settings) -> None:
    radio(settings)
    save(settings, *two_concerts())
    load_all(conn, settings)
    loaded = dump(conn)
    load_all(conn, settings)
    assert dump(conn) == loaded


def test_a_song_the_radio_plays_later_joins_its_recording(
    conn: psycopg.Connection, settings: Settings
) -> None:
    save(settings, setlist(1, [{"name": "First Song"}]))
    load_all(conn, settings)
    assert rows(conn, "select key from tracks") == [("live:invented|first song",)]
    radio(settings)
    load_all(conn, settings)
    assert rows(conn, "select key from tracks") == [("first",)]
    assert rows(conn, SONGS_PLAYED)[0][-1] == "first"


def test_many_concerts_gone_at_once_are_kept_unless_accepted(
    conn: psycopg.Connection, settings: Settings
) -> None:
    first, second = two_concerts()
    save(settings, first, second)
    load_all(conn, settings)
    save(settings, first)
    summary = load_all(conn, settings)
    assert summary.live.kept_removed == {"the-invented": 1}
    assert rows(conn, "select count(*) from events where kind = 'concert'") == [(2,)]
    load_all(conn, settings, accept_removals=True)
    assert rows(conn, "select external_id from events where kind = 'concert'") == [("id-2",)]


def test_marks_outlive_their_concert_leaving_and_coming_back(
    conn: psycopg.Connection, settings: Settings
) -> None:
    first, second = two_concerts()
    save(settings, first, second)
    load_all(conn, settings)
    marks = "select person, external_id from concert_marks order by external_id"
    conn.execute(
        "insert into concert_marks (person, source, external_id)"
        " select 'someone', source, external_id from events where kind = 'concert'"
    )
    save(settings, first)
    load_all(conn, settings, accept_removals=True)
    concerts = "select count(*) from events where kind = 'concert'"
    assert rows(conn, concerts) == [(1,)]
    save(settings, first, second)
    load_all(conn, settings)
    assert rows(conn, marks) == [("someone", "id-1"), ("someone", "id-2")]
    marked = (
        "select count(*) from concert_marks m"
        " join events e using (source, external_id) where e.kind = 'concert'"
    )
    assert rows(conn, marked) == [(2,)]


def test_only_the_marker_writes_marks_and_favorites_and_the_reader_cannot_see_them(
    conn: psycopg.Connection,
) -> None:
    def may(role: str, table: str, privilege: str) -> bool:
        # Insert and update may be granted on some columns only.
        query = (
            "select has_any_column_privilege(%s, %s, %s)"
            if privilege in ("insert", "update")
            else "select has_table_privilege(%s, %s, %s)"
        )
        return conn.execute(query, (role, table, privilege)).fetchone() == (True,)

    assert not may("audio_scraper_reader", "concert_marks", "select")
    for privilege in ("select", "insert", "delete"):
        assert may("audio_scraper_marker", "concert_marks", privilege)
    assert not may("audio_scraper_marker", "concert_marks", "update")
    assert not may("audio_scraper_reader", "favorites", "select")
    for privilege in ("select", "insert", "delete"):
        assert may("audio_scraper_marker", "favorites", privilege)
    assert not may("audio_scraper_marker", "favorites", "update")
    assert may("audio_scraper_marker", "events", "select")
    for table in ("events", "series", "tracks", "event_songs", "artists", "recording_slugs"):
        for privilege in ("insert", "update", "delete", "truncate"):
            assert not may("audio_scraper_marker", table, privilege)
    assert not may("audio_scraper_marker", "tracks", "select")
    assert not may("audio_scraper_marker", "detections", "select")
    assert not may("audio_scraper_marker", "artists", "select")
    assert not may("audio_scraper_marker", "recording_slugs", "select")

    def may_read(table: str, column: str) -> bool:
        query = "select has_column_privilege('audio_scraper_marker', %s, %s, 'select')"
        return conn.execute(query, (table, column)).fetchone() == (True,)

    assert may_read("artists", "slug")
    assert may_read("recording_slugs", "slug")
    assert may_read("series", "kind")
    assert may_read("series", "slug")
    assert not may_read("series", "name")
    assert not may_read("artists", "name")
    assert not may_read("recording_slugs", "recording")


def write_by_hand(settings: Settings, *concerts: Concert) -> None:
    JsonStore(settings.concerts_dir).write(
        local_concerts_file("the-invented"),
        BandConcerts(band="The Invented", concerts=concerts),
    )


def test_by_hand_only_leaves_synced_concerts_out(
    conn: psycopg.Connection, settings: Settings
) -> None:
    radio(settings)
    save(settings, *two_concerts())
    own = Concert(
        id="the-invented-2024-05-01",
        date=date(2024, 5, 1),
        sets=(ConcertSet(songs=(ConcertSong(title="First Song"),)),),
    )
    write_by_hand(settings, own)
    summary = load_all(conn, settings, by_hand_only=True)
    assert (summary.live.bands, summary.live.concerts, summary.live.played) == (1, 1, 1)
    assert rows(conn, "select external_id from events where kind = 'concert'") == [(own.id,)]
    assert rows(
        conn,
        "select a.name from series s join artists a on a.id = s.artist_id where s.kind = 'live'",
    ) == [("The Invented",)]

    write_by_hand(settings)
    load_all(conn, settings, by_hand_only=True, accept_removals=True)
    assert rows(conn, "select count(*) from events where kind = 'concert'") == [(0,)]


def test_by_hand_only_skips_a_band_with_only_synced_concerts(
    conn: psycopg.Connection, settings: Settings
) -> None:
    save(settings, *two_concerts())
    summary = load_all(conn, settings, by_hand_only=True)
    assert (summary.live.bands, summary.live.unfetched) == (0, [])
    assert rows(conn, "select count(*) from series where kind = 'live'") == [(0,)]


def test_the_load_command_sends_a_hosted_database_no_synced_concerts(
    conn: psycopg.Connection,
    migrated_url: str,
    settings: Settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    save(settings, *two_concerts())
    write_by_hand(settings, Concert(id="the-invented-2024-05-01", date=date(2024, 5, 1)))
    conn.commit()
    point_commands_at(migrated_url, settings, monkeypatch)
    monkeypatch.setattr("on_air.cli.load.is_local", lambda _conn: False)
    result = CliRunner().invoke(app, ["load", "--offline"], terminal_width=200)
    assert result.exit_code == 0, result.output
    assert "Left out synced concerts" in result.output
    assert rows(conn, "select external_id from events where kind = 'concert'") == [
        ("the-invented-2024-05-01",)
    ]


def test_a_band_never_fetched_is_named(conn: psycopg.Connection, settings: Settings) -> None:
    settings.bands_dir.mkdir(parents=True)
    (settings.bands_dir / "later.toml").write_text(f'slug = "later"\nmbid = "{MBID}"\n')
    summary = load_all(conn, settings)
    assert summary.live.unfetched == ["later"]


def test_concerts_load_from_the_band_file_alone_keeping_no_address(
    conn: psycopg.Connection, settings: Settings
) -> None:
    save(settings, *two_concerts())
    load_all(conn, settings)
    assert rows(conn, "select distinct source, url from events where kind = 'concert'") == [
        ("concerts", None)
    ]
    assert rows(conn, "select distinct source from venues union select source from cities") == [
        ("concerts",)
    ]


def test_loaded_concerts_lose_their_address_and_service_keeping_their_ids(
    database_url: str,
) -> None:
    with psycopg.connect(database_url, autocommit=True) as conn:
        apply_migrations_before(conn, "0018")
        conn.execute(
            "insert into series (slug, name, source, account, kind)"
            " values ('band', 'Band', 'setlistfm', 'mbid', 'live')"
        )
        conn.execute(
            "insert into cities (name, source, external_id) values ('Town', 'setlistfm', 'c1')"
        )
        conn.execute(
            "insert into venues (name, source, external_id) values ('Hall', 'setlistfm', 'v1')"
        )
        conn.execute(
            "insert into events (series_id, source, external_id, url, title, aired_on, kind)"
            " select id, 'setlistfm', 'id-1', 'https://x.test/1', 'Hall', '2024-03-01', 'concert'"
            " from series"
        )
        [(before,)] = rows(conn, "select id from events")
        assert migrate(conn) == [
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
        assert rows(conn, "select id, source, url from events") == [(before, "concerts", None)]
        assert (
            rows(
                conn,
                "select source from series union all select source from cities"
                " union all select source from venues",
            )
            == [("concerts",)] * 3
        )
        with pytest.raises(psycopg.errors.CheckViolation):
            conn.execute(
                "insert into events (series_id, source, external_id, title, published_at,"
                " duration_s) select id, 'mixcloud', '/e/', 'E', now(), 60 from series"
            )


def test_concerts_written_by_hand_are_added_and_win_over_synced_ones(
    conn: psycopg.Connection, settings: Settings
) -> None:
    save(settings, *two_concerts())
    corrected = Concert(
        id="id-1",
        date=date(2024, 3, 1),
        sets=(ConcertSet(songs=(ConcertSong(title="Corrected Song"),)),),
    )
    added = Concert(
        id="the-invented-2024-05-01",
        date=date(2024, 5, 1),
        sets=(ConcertSet(songs=(ConcertSong(title="First Song"),)),),
    )
    JsonStore(settings.concerts_dir).write(
        local_concerts_file("the-invented"),
        BandConcerts(band="The Invented", concerts=(corrected, added)),
    )
    load_all(conn, settings)
    assert rows(
        conn,
        "select e.external_id, s.title from events e join event_songs s on s.event_id = e.id"
        " where e.external_id in ('id-1', 'the-invented-2024-05-01') order by 1",
    ) == [("id-1", "Corrected Song"), ("the-invented-2024-05-01", "First Song")]
    assert rows(conn, "select count(*) from events where kind = 'concert'") == [(3,)]


def test_concert_notes_load_only_when_written_by_hand(
    conn: psycopg.Connection, settings: Settings
) -> None:
    save(settings, two_concerts()[0], setlist(1, [{"name": "First Song", "info": "Tour debut"}]))
    store = JsonStore(settings.concerts_dir)
    synced = read_concerts(store, "the-invented")
    assert synced
    store.write(
        concerts_file("the-invented"),
        synced.model_copy(
            update={
                "concerts": tuple(
                    c.model_copy(update={"note": "x"}) if c.id == "id-1" else c
                    for c in synced.concerts
                )
            }
        ),
    )
    own = Concert(
        id="the-invented-2024-05-01",
        date=date(2024, 5, 1),
        note="My first one",
        sets=(ConcertSet(songs=(ConcertSong(title="First Song", note="Sang along"),)),),
    )
    store.write(
        local_concerts_file("the-invented"), BandConcerts(band="The Invented", concerts=(own,))
    )
    load_all(conn, settings)
    assert rows(conn, "select external_id, note from events where kind = 'concert' order by 1") == [
        ("id-1", None),
        ("id-2", None),
        ("the-invented-2024-05-01", "My first one"),
    ]
    assert rows(conn, "select note from event_songs where note is not null order by 1") == [
        ("Sang along",),
        ("Tour debut",),
    ]


ALBUM_SONGS = """
select a.title, a.released, s.title, (
    select string_agg(distinct t.key, ',')
    from album_song_tracks m join tracks t on t.id = m.track_id
    where (m.album_id, m.ord) = (s.album_id, s.ord)
) from albums a join album_songs s on s.album_id = a.id order by a.ord, s.ord
"""


def test_albums_load_with_their_songs_matched_to_the_band_s_recordings(
    conn: psycopg.Connection, settings: Settings
) -> None:
    radio(settings)
    save(settings, *two_concerts())
    store = JsonStore(settings.albums_dir)
    first = Album(
        id="g1",
        title="Debut",
        released="2020",
        songs=("First Song - Remastered", "Borrowed Tune, Pt. 2", "Unplayed"),
    )
    store.write(
        albums_file("the-invented"),
        BandAlbums(
            mbid=MBID,
            synced_at=SYNCED_AT,
            albums=(first, Album(id="g2", title="Next", kind="ep", songs=("New One / Coda",))),
        ),
    )
    load_all(conn, settings)
    found = rows(conn, ALBUM_SONGS)
    assert [(album, song) for album, _, song, _ in found] == [
        ("Debut", "First Song - Remastered"),
        ("Debut", "Borrowed Tune, Pt. 2"),
        ("Debut", "Unplayed"),
        ("Next", "New One / Coda"),
    ]
    keys = {song: key for _, _, song, key in found}
    # Matched by title however the version is spelled: to the radio's recording, to a song
    # known only live from a medley, and to a part of a cover played whole, credited to its
    # writer; a song never played, nothing.
    assert keys["First Song - Remastered"] == "first"
    live_only = keys["New One / Coda"]
    assert isinstance(live_only, str)
    assert live_only.startswith("live:")
    assert keys["Borrowed Tune, Pt. 2"] is not None
    assert keys["Unplayed"] is None

    store.write(
        albums_file("the-invented"),
        BandAlbums(mbid=MBID, synced_at=SYNCED_AT, albums=(first,)),
    )
    load_all(conn, settings)
    assert {album for album, *_ in rows(conn, ALBUM_SONGS)} == {"Debut"}


def test_a_band_s_damaged_concerts_or_albums_stay_as_last_loaded(
    conn: psycopg.Connection, settings: Settings
) -> None:
    radio(settings)
    save(settings, *two_concerts())
    JsonStore(settings.albums_dir).write(
        albums_file("the-invented"),
        BandAlbums(
            mbid=MBID, synced_at=SYNCED_AT, albums=(Album(id="g1", title="Debut", songs=("A",)),)
        ),
    )
    load_all(conn, settings)
    (settings.albums_dir / "the-invented.json").write_text("{not json")
    save(settings, two_concerts()[0])

    summary = load_all(conn, settings, accept_removals=True)

    assert summary.live.unreadable == ["the-invented"]
    assert summary.skipped == 1
    assert rows(conn, "select count(*) from events where kind = 'concert'") == [(1,)]
    assert rows(conn, "select title from albums") == [("Debut",)]

    (settings.concerts_dir / "the-invented.json").write_text("{not json")
    summary = load_all(conn, settings)
    assert summary.live.unreadable == ["the-invented"]
    assert rows(conn, "select count(*) from events where kind = 'concert'") == [(1,)]


def test_the_load_command_skips_a_band_whose_concerts_file_is_damaged(
    migrated_url: str, settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    save(settings, *two_concerts())
    (settings.concerts_dir / "the-invented.json").write_text("{not json")
    # Sorts after the-invented, so it loads after the damaged band.
    (settings.bands_dir / "the-later.toml").write_text(
        'slug = "the-later"\nmbid = "00000000-0000-4000-8000-000000000009"\n'
    )
    JsonStore(settings.concerts_dir).write(
        local_concerts_file("the-later"),
        BandConcerts(
            band="The Later", concerts=(Concert(id="the-later-1", date=date(2024, 1, 1)),)
        ),
    )
    point_commands_at(migrated_url, settings, monkeypatch)
    result = CliRunner().invoke(app, ["load", "--offline"], terminal_width=200)
    assert result.exit_code == 1, result.output
    assert "Can't read the concerts or albums file of the-invented" in result.output
    with psycopg.connect(migrated_url) as conn:
        assert rows(conn, "select external_id from events where kind = 'concert'") == [
            ("the-later-1",)
        ]
