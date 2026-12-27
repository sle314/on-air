from datetime import UTC, date, datetime
from typing import LiteralString

import psycopg
from psycopg import sql
from pydantic import JsonValue

from on_air.answers import Record
from on_air.catalog.facts import ArtistImage, SongCover
from on_air.config import Settings
from on_air.domain.models import ClipResult, Episode, Match, ReferenceTrack, Track, TrackPlay
from on_air.params import AnalysisParams
from on_air.runs import RunRecord
from on_air.storage import EPISODE, PLAYS, RUN, JsonStore, episode_dir

CLIP_S = 12.0
STEP_S = 30.0


def track(key: str, artist: str = "Artist", title: str | None = None) -> Track:
    return Track(key=key, artist=artist, title=title or f"Song {key}")


def clips(*keys: str | None) -> list[ClipResult]:
    """One clip per key, STEP_S apart; None is a clip with no match."""
    return [
        ClipResult(
            offset_s=index * STEP_S,
            length_s=CLIP_S,
            match=Match(track=track(key), skew=0.0) if key else None,
        )
        for index, key in enumerate(keys)
    ]


def play(
    key: str, start_s: float = 0.0, artist: str = "Artist", title: str | None = None
) -> TrackPlay:
    return TrackPlay(track=track(key, artist, title), start_s=start_s, end_s=start_s + 60, hits=2)


def reference(artist: str, title: str, start_s: int | None = None) -> ReferenceTrack:
    return ReferenceTrack(artist=artist, title=title, start_s=start_s)


def episode(title: str = "Show - 11.12.2026.", published: str = "2026-12-11T11:36:10Z") -> Episode:
    return Episode(
        source="mixcloud",
        external_id="/user/show-11122026/",
        url="https://www.mixcloud.com/user/show-11122026/",
        title=title,
        published_at=datetime.fromisoformat(published).astimezone(UTC),
        duration_s=3600,
    )


ISRC = "YUA018600001"
EKV = "ekv-id"


def musicbrainz_recording(
    mbid: str,
    *artists: tuple[str, str],
    released: str = "1986",
    title: str = "Song",
    releases: list[JsonValue] | None = None,
    disambiguation: str = "",
) -> Record:
    credit: list[JsonValue] = [
        {"name": name, "artist": {"id": artist, "name": name}} for artist, name in artists
    ]
    return {
        "id": mbid,
        "title": title,
        "first-release-date": released,
        "disambiguation": disambiguation,
        "artist-credit": credit,
        "releases": releases or [],
    }


def musicbrainz_release(when: str, *places: str) -> JsonValue:
    """Out on that day in each place, or with no place given when none."""
    events: list[JsonValue] = [
        {"date": when, "area": {"iso-3166-1-codes": [place]}} for place in places
    ]
    return {"date": when, "release-events": events or [{"date": when}]}


def musicbrainz_found(mbid: str, name: str, score: int) -> Record:
    return {"id": mbid, "name": name, "score": score}


SHAZAM_TRACK: dict[str, JsonValue] = {
    "key": "154037463",
    "title": "Baba O'Riley",
    "subtitle": "The Who",
    "isrc": "GBUM71405411",
    "url": "https://www.shazam.com/track/154037463/baba-oriley",
    "genres": {"primary": "Rock"},
    "images": {"coverart": "https://img/400.jpg", "coverarthq": "https://img/hq.jpg"},
    "albumadamid": "1440873114",
    "artists": [{"id": "42", "adamid": "171578"}],
    "hub": {
        "actions": [
            {"name": "apple", "type": "applemusicplay", "id": "1440873128"},
            {"name": "apple", "type": "uri", "uri": "https://audio/preview.m4a"},
        ]
    },
    "sections": [
        {
            "metadata": [
                {"title": "Album", "text": "Who's Next"},
                {"title": "Label", "text": "Geffen"},
                {"title": "Released", "text": "1971"},
            ]
        },
        {"type": "VIDEO"},
    ],
}


IMAGE = ArtistImage(
    url="https://upload.wikimedia.org/400px.jpg",
    page_url="https://commons.wikimedia.org/wiki/File:Balasevic_2009.jpg",
    source="wikimedia",
    author="Ana & Bo",
    licence="CC BY-SA 3.0",
    licence_url="https://creativecommons.org/licenses/by-sa/3.0",
)


COVER = SongCover(
    url="https://coverartarchive.org/release/r1/1-500.jpg",
    page_url="https://musicbrainz.org/release-group/g1",
    source="coverartarchive",
)


SCAN_PARAMS = AnalysisParams(step_s=20, clip_s=12, stride=1)
SCAN_ANSWERS = ["a", "a", None, "b", "b"]
SCAN_URL = "fake://episode"


def listed(day: int) -> Episode:
    found = episode(f"Show - {day:02}.12.2026.", f"2026-12-{day:02}T12:00:00Z")
    update = {"external_id": f"/show-{day}/", "aired_on": date(2026, 12, day)}
    return found.model_copy(update=update)


def write_run(
    settings: Settings, found: Episode, plays: list[TrackPlay], failed_at: tuple[float, ...] = ()
) -> None:
    store = JsonStore(episode_dir(settings.runs_dir, found))
    store.write(EPISODE, found.model_copy(update={"aired_on": None}))
    store.write(PLAYS, plays)
    record = RunRecord(
        params=AnalysisParams(), clips=10, failed=len(failed_at), failed_at=failed_at
    )
    store.write(RUN, record)


def rows(conn: psycopg.Connection, query: LiteralString) -> list[tuple[object, ...]]:
    return conn.execute(query).fetchall()


# Detections are deleted and inserted again on every load, so only their ids may change.
_RENUMBERED = {"detections": "id"}


def dump(conn: psycopg.Connection) -> dict[str, list[tuple[object, ...]]]:
    """Every row of every table, in a fixed order."""
    tables = conn.execute(
        "select table_name from information_schema.tables"
        " where table_schema = 'public' and table_type = 'BASE TABLE' order by 1"
    ).fetchall()
    dumped = {}
    for (table,) in tables:
        columns = [
            column
            for (column,) in conn.execute(
                "select column_name from information_schema.columns"
                " where table_schema = 'public' and table_name = %s order by ordinal_position",
                (table,),
            ).fetchall()
            if _RENUMBERED.get(table) != column
        ]
        names = sql.SQL(", ").join(map(sql.Identifier, columns))
        query = sql.SQL("select {c} from {t} order by {c}").format(c=names, t=sql.Identifier(table))
        dumped[table] = conn.execute(query).fetchall()
    return dumped


def released(key: str, artist: str, title: str, **fields: object) -> TrackPlay:
    found = play(key, artist=artist, title=title)
    return found.model_copy(update={"track": found.track.model_copy(update=fields)})
