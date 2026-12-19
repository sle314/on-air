import psycopg

from on_air.db.namesakes import MOVE_CREDITS_TO_SURVIVOR


def test_two_namesakes_credited_on_one_track_move_onto_the_survivor_once(
    conn: psycopg.Connection,
) -> None:
    # A copy of the table, so the statement runs without a whole load around it.
    conn.execute(
        "create temp table track_artists (track_id bigint, artist_id bigint,"
        " position smallint, primary key (track_id, artist_id))"
    )
    conn.execute("insert into track_artists values (1, 10, 2), (1, 11, 1), (2, 12, 0)")
    conn.execute(MOVE_CREDITS_TO_SURVIVOR, {"kept": 12, "merged": [10, 11]})
    moved = "select track_id, position from track_artists where artist_id = 12 order by 1"
    assert conn.execute(moved).fetchall() == [(1, 1), (2, 0)]
