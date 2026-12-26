from collections.abc import Mapping, Sequence
from dataclasses import dataclass

from psycopg import Connection, sql


@dataclass(frozen=True)
class Table:
    """How rows of a table are matched and merged. By default an update never replaces a
    known value with a missing one, so loading an older run cannot erase metadata a newer
    one brought; replace overwrites every column, for rows one file describes whole, so a
    value taken out of the file is cleared."""

    name: str
    key: Sequence[str]
    returning: str = "id"
    replace: bool = False


SHOWS = Table("series", ("slug",), replace=True)
LISTED_EPISODES = Table("events", ("source", "external_id"), replace=True)
# A run's own copy of an episode no listing names lacks the show and air date one gave it.
EPISODES = Table("events", ("source", "external_id"))
TRACKS = Table("tracks", ("key",))
CITIES = Table("cities", ("source", "external_id"), replace=True)
VENUES = Table("venues", ("source", "external_id"), replace=True)
TOURS = Table("tours", ("series_id", "name"))
ALBUMS = Table("albums", ("series_id", "source_id"), replace=True)
ARTISTS = Table("artists", ("key",))
ANALYSIS_RUNS = Table("analysis_runs", ("episode_id",), returning="episode_id", replace=True)


type Key = tuple[object, ...]

# Postgres takes at most 65,535 values in one statement.
MAX_VALUES = 65_535


def upsert(conn: Connection, table: Table, row: Mapping[str, object]) -> int:
    return next(iter(upsert_many(conn, table, [row]).values()))


def upsert_many(
    conn: Connection, table: Table, rows: Sequence[Mapping[str, object]]
) -> dict[Key, int]:
    """Each row's id by its key, in as few statements as the values allow. Rows sharing a key
    are merged first the way upserting them one after another would, since one statement
    cannot change a row twice."""
    merged: dict[Key, Mapping[str, object]] = {}
    for row in rows:
        key = tuple(row[column] for column in table.key)
        before = merged.get(key)
        merged[key] = (
            {c: before[c] if value is None else value for c, value in row.items()}
            if before and not table.replace
            else row
        )
    if not merged:
        return {}
    columns = list(next(iter(merged.values())))
    per_statement = MAX_VALUES // len(columns)
    values = [[row[column] for column in columns] for row in merged.values()]
    ids: dict[Key, int] = {}
    for start in range(0, len(values), per_statement):
        chunk = values[start : start + per_statement]
        query = _statement(table, columns, len(chunk))
        params = [value for row in chunk for value in row]
        for *key, found in conn.execute(query, params).fetchall():
            ids[tuple(key)] = found
    return ids


def _statement(table: Table, columns: Sequence[str], count: int) -> sql.Composed:
    name = sql.Identifier(table.name)
    merge = "{c} = excluded.{c}" if table.replace else "{c} = coalesce(excluded.{c}, {t}.{c})"
    updates = [
        sql.SQL(merge).format(c=sql.Identifier(c), t=name) for c in columns if c not in table.key
    ] or [
        # A row that is only its key changes nothing, but must still return the id it has.
        sql.SQL("{c} = excluded.{c}").format(c=sql.Identifier(table.key[0]))
    ]
    one_row = sql.SQL("({})").format(sql.SQL(", ").join(sql.Placeholder() * len(columns)))
    return sql.SQL(
        "insert into {t} ({cols}) values {rows} on conflict ({key}) do update set {sets}"
        " returning {key}, {ret}"
    ).format(
        t=name,
        cols=sql.SQL(", ").join(map(sql.Identifier, columns)),
        rows=sql.SQL(", ").join([one_row] * count),
        key=sql.SQL(", ").join(map(sql.Identifier, table.key)),
        sets=sql.SQL(", ").join(updates),
        ret=sql.Identifier(table.returning),
    )
