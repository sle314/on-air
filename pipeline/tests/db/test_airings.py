import psycopg
import pytest
from tests.factories import listed, released, rows, write_run

from audio_scraper.config import Settings
from audio_scraper.db.load import load_all
from audio_scraper.domain.models import TrackPlay

ISRC = "GBUM71405411"


def heard(key: str, start_s: float, end_s: float, isrc: str | None = ISRC) -> TrackPlay:
    found = released(key, "Queen", f"Somebody To Love {key}", isrc=isrc)
    return found.model_copy(update={"start_s": start_s, "end_s": end_s})


def airings(conn: psycopg.Connection, settings: Settings, plays: list[TrackPlay]) -> list[tuple]:
    write_run(settings, listed(11), plays)
    load_all(conn, settings)
    return rows(
        conn,
        "select t.key, a.start_s, a.end_s, a.hits from airings a"
        " join tracks t on t.id = a.track_id order by a.start_s",
    )


def test_copies_back_to_back_are_one_airing(conn: psycopg.Connection, settings: Settings) -> None:
    plays = [heard("a1", 0, 60), heard("a2", 60, 120)]
    assert airings(conn, settings, plays) == [("a1", 0, 120, 4)]


def test_alternating_copies_are_one_airing(conn: psycopg.Connection, settings: Settings) -> None:
    plays = [heard("a1", 0, 60), heard("a2", 72, 84), heard("a3", 96, 156)]
    assert [key for key, *_ in airings(conn, settings, plays)] == ["a1"]


def test_a_long_play_holding_a_short_one_does_not_split_what_follows(
    conn: psycopg.Connection, settings: Settings
) -> None:
    plays = [heard("a1", 0, 400), heard("a2", 60, 72), heard("a3", 450, 500)]
    assert airings(conn, settings, plays) == [("a1", 0, 500, 6)]


def test_another_song_in_between_keeps_airings_apart(
    conn: psycopg.Connection, settings: Settings
) -> None:
    plays = [heard("a1", 0, 72), heard("b1", 120, 252, isrc="USAT21200001"), heard("a2", 300, 372)]
    assert [key for key, *_ in airings(conn, settings, plays)] == ["a1", "b1", "a2"]


def test_a_song_that_began_inside_a_copy_still_splits_the_next(
    conn: psycopg.Connection, settings: Settings
) -> None:
    plays = [heard("a1", 0, 192), heard("b1", 120, 372, isrc="USAT21200001"), heard("a2", 420, 492)]
    assert [key for key, *_ in airings(conn, settings, plays)] == ["a1", "b1", "a2"]


def test_one_stray_clip_of_another_song_does_not_split_copies(
    conn: psycopg.Connection, settings: Settings
) -> None:
    plays = [heard("a1", 0, 132), heard("b1", 60, 192, isrc="USAT21200001"), heard("a2", 240, 312)]
    assert [key for key, *_ in airings(conn, settings, plays)] == ["a1", "b1"]


def test_a_song_heard_on_one_clip_between_two_copies_does_not_split_them(
    conn: psycopg.Connection, settings: Settings
) -> None:
    plays = [
        heard("a1", 0, 132),
        heard("b1", 60, 312, isrc="USAT21200001"),
        heard("a2", 240, 372),
    ]
    assert [key for key, *_ in airings(conn, settings, plays)] == ["a1", "b1"]


def test_plays_of_one_entry_that_aggregation_split_stay_apart(
    conn: psycopg.Connection, settings: Settings
) -> None:
    plays = [heard("a1", 0, 72), heard("a1", 240, 312)]
    assert [start for _, start, *_ in airings(conn, settings, plays)] == [0, 240]


def test_an_entry_split_while_another_copy_plays_on_stays_one_airing(
    conn: psycopg.Connection, settings: Settings
) -> None:
    plays = [heard("y", 0, 492), heard("x", 60, 192), heard("x", 420, 552)]
    assert [start for _, start, *_ in airings(conn, settings, plays)] == [0]


def test_an_entry_resuming_on_the_clip_after_another_copy_stays_one_airing(
    conn: psycopg.Connection, settings: Settings
) -> None:
    plays = [heard("y", 0, 432), heard("x", 60, 192), heard("x", 480, 612)]
    assert [start for _, start, *_ in airings(conn, settings, plays)] == [0]


def test_one_missed_clip_after_another_copy_does_not_split_an_entry(
    conn: psycopg.Connection, settings: Settings
) -> None:
    plays = [heard("y", 0, 432), heard("x", 60, 192), heard("x", 540, 672)]
    assert [start for _, start, *_ in airings(conn, settings, plays)] == [0]


def test_a_song_overlapping_a_copy_does_not_split_it(
    conn: psycopg.Connection, settings: Settings
) -> None:
    plays = [heard("a1", 0, 300), heard("b1", 250, 500, isrc="USAT21200001"), heard("a2", 260, 290)]
    assert [key for key, *_ in airings(conn, settings, plays)] == ["a1", "b1"]


@pytest.mark.parametrize(("next_start_s", "expected"), [(288, ["a1"]), (289, ["a1", "a2"])])
def test_copies_further_apart_than_one_play_bridges_are_two_airings(
    conn: psycopg.Connection, settings: Settings, next_start_s: float, expected: list[str]
) -> None:
    """With the default params, three missed 60 s steps bridge 228 s past a play's end."""
    plays = [heard("a1", 0, 60), heard("a2", next_start_s, next_start_s + 60)]
    assert [key for key, *_ in airings(conn, settings, plays)] == expected


def test_the_gap_follows_the_run_params(conn: psycopg.Connection, settings: Settings) -> None:
    plays = [heard("a1", 0, 60), heard("a2", 288, 348)]
    assert [key for key, *_ in airings(conn, settings, plays)] == ["a1"]
    conn.execute("update analysis_runs set params = jsonb_set(params, '{step_s}', '30')")
    assert len(rows(conn, "select * from airings")) == 2


def test_a_cover_never_joins_the_original(conn: psycopg.Connection, settings: Settings) -> None:
    plays = [heard("a1", 0, 60), released("c1", "Aretha Franklin", "Somebody To Love")]
    plays[1] = plays[1].model_copy(update={"start_s": 60, "end_s": 120})
    assert [key for key, *_ in airings(conn, settings, plays)] == ["a1", "c1"]


def test_readers_can_see_airings(conn: psycopg.Connection) -> None:
    privilege = "select has_table_privilege('audio_scraper_reader', 'airings', 'select')"
    assert rows(conn, privilege) == [(True,)]
