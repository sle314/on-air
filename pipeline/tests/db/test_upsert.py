import psycopg
import pytest

from audio_scraper.db import upsert as upserts
from audio_scraper.db.upsert import ARTISTS, Table, upsert, upsert_many

SHOW = {"slug": "s", "name": "Show", "source": "mixcloud", "account": "a", "weekday": None}
MERGING = Table("shows", ("slug",))


def test_rows_sharing_a_key_merge_as_upserted_one_after_another(
    conn: psycopg.Connection,
) -> None:
    upsert(conn, MERGING, SHOW)
    ids = upsert_many(
        conn,
        MERGING,
        [{**SHOW, "name": None, "weekday": 1}, {**SHOW, "name": "Renamed", "weekday": None}],
    )
    found = conn.execute("select id, name, weekday from shows").fetchall()
    assert found == [(ids["s",], "Renamed", 1)]


def test_a_replacing_table_takes_the_last_row_whole(conn: psycopg.Connection) -> None:
    replacing = Table("shows", ("slug",), replace=True)
    upsert_many(conn, replacing, [{**SHOW, "weekday": 1}, {**SHOW, "weekday": None}])
    assert conn.execute("select weekday from shows").fetchall() == [(None,)]


def test_rows_beyond_one_statement_are_split(
    conn: psycopg.Connection, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(upserts, "MAX_VALUES", 6)
    rows = [{"key": f"k{n}", "name": f"N{n}", "name_key": f"n{n}"} for n in range(5)]
    ids = upsert_many(conn, ARTISTS, rows)
    assert sorted(ids) == [(f"k{n}",) for n in range(5)]
    assert conn.execute("select count(*) from artists").fetchone() == (5,)


def test_no_rows_ask_nothing(conn: psycopg.Connection) -> None:
    assert upsert_many(conn, ARTISTS, []) == {}
