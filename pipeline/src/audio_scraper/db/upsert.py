from collections.abc import Mapping, Sequence
from dataclasses import dataclass

from psycopg import Connection, sql


@dataclass(frozen=True)
class Table:
    """How rows of a table are matched and merged. By default an update never replaces a
    known value with a missing one, so loading an older run cannot erase metadata a newer
    one brought; replace overwrites every column, for rows that describe one run whole."""

    name: str
    key: Sequence[str]
    returning: str = "id"
    replace: bool = False


SHOWS = Table("shows", ("slug",))
EPISODES = Table("episodes", ("source", "external_id"))
TRACKS = Table("tracks", ("key",))
ARTISTS = Table("artists", ("key",))
ANALYSIS_RUNS = Table("analysis_runs", ("episode_id",), returning="episode_id", replace=True)


def upsert(conn: Connection, table: Table, row: Mapping[str, object]) -> int:
    name = sql.Identifier(table.name)
    merge = "{c} = excluded.{c}" if table.replace else "{c} = coalesce(excluded.{c}, {t}.{c})"
    updates = [
        sql.SQL(merge).format(c=sql.Identifier(c), t=name) for c in row if c not in table.key
    ]
    query = sql.SQL(
        "insert into {t} ({cols}) values ({vals}) on conflict ({key}) do update set {sets}"
        " returning {ret}"
    ).format(
        t=name,
        cols=sql.SQL(", ").join(map(sql.Identifier, row)),
        vals=sql.SQL(", ").join(sql.Placeholder() * len(row)),
        key=sql.SQL(", ").join(map(sql.Identifier, table.key)),
        sets=sql.SQL(", ").join(updates),
        ret=sql.Identifier(table.returning),
    )
    found = conn.execute(query, list(row.values())).fetchone()
    assert found is not None  # noqa: S101 - "returning" always yields the row
    return found[0]
