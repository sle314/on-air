import psycopg
import pytest
from tests.factories import rows

# Invented: no real band, venue or concert.
SCHEMA_ROWS = """
insert into series (slug, name, source, account) values ('a-show', 'A Show', 'mixcloud', 'acct');
insert into series (slug, name, source, account, kind)
    values ('a-band', 'A Band', 'concerts', 'band-1', 'live');
insert into events (series_id, source, external_id, url, title, published_at, duration_s)
    select id, 'mixcloud', 'ep', 'https://example.test/ep', 'Episode', now(), 3600
    from series where slug = 'a-show';
insert into cities (name, country, source, external_id) values ('Town', 'HR', 'concerts', 'c1');
insert into venues (name, city_id, source, external_id)
    select 'Hall', id, 'concerts', 'v1' from cities;
insert into events (series_id, source, external_id, url, title, aired_on, kind, venue_id)
    select s.id, 'concerts', e.id, 'https://example.test/' || e.id, 'Hall, Town', '2024-03-01',
           'concert', v.id
    from series s, venues v, (values ('played'), ('tape-only')) e (id)
    where s.slug = 'a-band';
insert into tracks (key, title, artist, recording, song_key, version_key) values
    ('t1', 'First Song', 'A Band', 'rec-1', 'a band|first song', 'a band|first song'),
    ('t2', 'Second Song', 'A Band', 'rec-2', 'a band|second song', 'a band|second song');
insert into event_sets (event_id, number) select id, 0 from events where kind = 'concert';
insert into event_sets (event_id, number, encore)
    select id, 1, 1 from events where external_id = 'played';
insert into event_songs (event_id, position, set_number, track_id, title, artist, tape)
    select e.id, p.position, p.set_number, t.id, p.title, 'A Band', p.tape
    from events e
    cross join (values
        (0, 0, 't1', 'First Song', false),
        (1, 0, null, 'Intro', true),
        (2, 1, 't2', 'Second Song', false)
    ) p (position, set_number, key, title, tape)
    left join tracks t on t.key = p.key
    where e.external_id = 'played';
insert into event_songs (event_id, position, set_number, title, tape)
    select id, 0, 0, 'Intro', true from events where external_id = 'tape-only';
"""


@pytest.fixture
def concerts(conn: psycopg.Connection) -> psycopg.Connection:
    conn.execute(SCHEMA_ROWS)
    return conn


def test_radio_views_leave_bands_and_concerts_out(concerts: psycopg.Connection) -> None:
    assert rows(concerts, "select slug from radio_series") == [("a-show",)]
    assert rows(concerts, "select title from radio_events") == [("Episode",)]


def test_plays_hold_a_concerts_songs_in_order_without_tape(concerts: psycopg.Connection) -> None:
    assert rows(
        concerts,
        "select kind, recording, ord, start_s, hits from plays where kind = 'live' order by ord",
    ) == [("live", "rec-1", 0.0, None, None), ("live", "rec-2", 2.0, None, None)]


def test_a_concert_counts_once_a_song_of_it_is_known(concerts: psycopg.Connection) -> None:
    counted = "select e.external_id from counted_events c join events e on e.id = c.id"
    assert rows(concerts, counted) == [("played",)]


def test_a_radio_episode_still_needs_its_publication_and_length(
    concerts: psycopg.Connection,
) -> None:
    with pytest.raises(psycopg.errors.CheckViolation):
        concerts.execute(
            "insert into events (source, external_id, url, title) values ('m', 'x', 'u', 'T')"
        )


def test_deleting_a_concert_takes_its_sets_and_songs(concerts: psycopg.Connection) -> None:
    concerts.execute("delete from events where kind = 'concert'")
    assert rows(concerts, "select count(*) from event_sets") == [(0,)]
    assert rows(concerts, "select count(*) from event_songs") == [(0,)]
