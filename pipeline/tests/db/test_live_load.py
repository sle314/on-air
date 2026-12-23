from datetime import UTC, datetime

import psycopg
from pydantic import JsonValue
from tests.factories import dump, listed, play, rows, write_run
from tests.setlists.test_fetch import MBID, setlist

from on_air.answers import Record
from on_air.config import Settings
from on_air.db.load import load_all
from on_air.domain.concerts import BandConcerts, concerts_file
from on_air.setlists.answers import Setlist
from on_air.setlists.convert import concert_of
from on_air.setlists.fetch import SOURCES, Source, SourceFile
from on_air.storage import JsonStore

SYNCED_AT = datetime(2026, 12, 23, tzinfo=UTC)

# Invented: no real band, venue or concert.
SONGS: list[JsonValue] = [
    {"name": "Intro", "tape": True},
    {"name": "First Song"},
    {"name": "Borrowed Tune", "cover": {"name": "Someone Else"}},
    {"name": ""},
]


def save(settings: Settings, *answers: Record, sourced: bool = True) -> None:
    """The band's concerts and where they came from, as a sync leaves them."""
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
    if sourced:
        sources = {setlist.id: Source(url=setlist.url) for setlist in setlists}
        JsonStore(settings.setlists_dir / "the-invented").write(
            SOURCES, SourceFile(fetched_at=SYNCED_AT, mbid=MBID, concerts=sources)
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
    assert summary.live is not None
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
    assert summary.live is not None
    assert summary.live.kept_removed == {"the-invented": 1}
    assert rows(conn, "select count(*) from events where kind = 'concert'") == [(2,)]
    load_all(conn, settings, accept_removals=True)
    assert rows(conn, "select external_id from events where kind = 'concert'") == [("id-2",)]


def test_a_load_without_bands_leaves_them_out(conn: psycopg.Connection, settings: Settings) -> None:
    save(settings, *two_concerts())
    summary = load_all(conn, settings, bands=False)
    assert summary.live is None
    assert rows(conn, "select count(*) from series where kind = 'live'") == [(0,)]


def test_a_band_never_fetched_is_named(conn: psycopg.Connection, settings: Settings) -> None:
    settings.bands_dir.mkdir(parents=True)
    (settings.bands_dir / "later.toml").write_text(f'slug = "later"\nmbid = "{MBID}"\n')
    summary = load_all(conn, settings)
    assert summary.live is not None
    assert summary.live.unfetched == ["later"]


def test_concerts_without_their_sources_are_not_loaded(
    conn: psycopg.Connection, settings: Settings
) -> None:
    save(settings, *two_concerts(), sourced=False)
    summary = load_all(conn, settings)
    assert summary.live is not None
    assert summary.live.unfetched == ["the-invented"]
    assert rows(conn, "select count(*) from events where kind = 'concert'") == [(0,)]
