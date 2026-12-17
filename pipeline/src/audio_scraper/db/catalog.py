from psycopg import Connection

from audio_scraper.catalog.credits import Credit, recording_key, song_key, version_key
from audio_scraper.catalog.store import Catalog, fill_missing
from audio_scraper.db.rows import APPLE_MUSIC, artist_row, track_ids, track_row
from audio_scraper.db.upsert import ARTISTS, TRACKS, upsert
from audio_scraper.domain.models import Track

UPSERT_TRACK_ID = (
    "insert into track_external_ids (track_id, provider, kind, external_id)"
    " values (%s, %s, %s, %s) on conflict (track_id, provider, kind)"
    " do update set external_id = excluded.external_id"
)
UPSERT_ARTIST_ID = (
    "insert into artist_external_ids (artist_id, provider, external_id) values (%s, %s, %s)"
    " on conflict (artist_id, provider) do update set external_id = excluded.external_id"
)
INSERT_CREDIT = (
    "insert into track_artists (track_id, artist_id, position) values (%s, %s, %s)"
    " on conflict do nothing"
)

# A track without an ISRC is the recording of the same exact artist and title, if only one
# recording carries them.
ADOPT_RECORDINGS = """
update tracks t set recording = named.recording
from (
    select song_key, min(recording) as recording from tracks
    where recording like 'isrc:%' group by song_key having count(distinct recording) = 1
) named
where t.recording like 'name:%' and t.song_key = named.song_key
"""

# An artist known only by name is the one artist of that name some service identifies, if
# there is exactly one.
_IDENTIFIED = "exists (select from artist_external_ids x where x.artist_id = {}.id)"
_NAME_ONLY = f"not {_IDENTIFIED.format('named')}"
_SAME_IDENTIFIED_ARTIST = f"""
    select min(a.id) as id from artists a
    where a.name_key = named.name_key and {_IDENTIFIED.format("a")} having count(*) = 1
"""  # noqa: S608 - only constant text is interpolated
MOVE_CREDITS_TO_IDENTIFIED = f"""
insert into track_artists (track_id, artist_id, position)
select credit.track_id, same.id, credit.position
from track_artists credit
join artists named on named.id = credit.artist_id and {_NAME_ONLY}
join lateral ({_SAME_IDENTIFIED_ARTIST}) same on true
on conflict do nothing
"""  # noqa: S608 - only constant text is interpolated
DROP_MERGED = f"""
delete from artists named
where {_NAME_ONLY} and exists ({_SAME_IDENTIFIED_ARTIST})
"""  # noqa: S608 - only constant text is interpolated
DROP_UNCREDITED = (
    "delete from artists a where not exists (select from track_artists c where c.artist_id = a.id)"
)


class TrackWriter:
    """Writes each song once per load with its artists, again only when another of its
    versions adds details. What a scan saved wins over details fetched later, whichever
    episode is loaded first."""

    def __init__(self, conn: Connection, catalog: Catalog) -> None:
        self._conn = conn
        self._catalog = catalog
        self._written: dict[str, tuple[int, Track]] = {}
        self._before: dict[str, tuple[int, Track] | None] = {}
        # Songs whose credits stayed as loaded, their artist names being unknown this time.
        self.kept_credits: set[str] = set()
        self._kept_since: set[str] = set()

    def id_of(self, scanned: Track) -> int:
        if written := self._written.get(scanned.key):
            track_id, known = written
            scanned = fill_missing(known, scanned)
            if scanned == known:
                return track_id
        track = self._catalog.track(scanned)
        artists = self._catalog.credits(track)
        track_id = upsert(self._conn, TRACKS, track_row(track))
        for provider, kind, external_id in track_ids(track):
            self._conn.execute(UPSERT_TRACK_ID, (track_id, provider, kind, external_id))
        if self._catalog.names_known(track) or not self._credited(track_id):
            self._credit(track_id, artists)
        elif track.key not in self.kept_credits:
            self.kept_credits.add(track.key)
            self._kept_since.add(track.key)
        self._before.setdefault(track.key, self._written.get(track.key))
        self._written[track.key] = (track_id, scanned)
        return track_id

    def checkpoint(self) -> None:
        self._before = {}
        self._kept_since = set()

    def roll_back(self) -> None:
        """Forget the writes since the checkpoint, which a rolled-back savepoint undid."""
        for key, before in self._before.items():
            if before is None:
                del self._written[key]
            else:
                self._written[key] = before
        self._before = {}
        self.kept_credits -= self._kept_since
        self._kept_since = set()

    def _credited(self, track_id: int) -> bool:
        found = self._conn.execute(
            "select exists (select from track_artists where track_id = %s)", (track_id,)
        ).fetchone()
        return bool(found and found[0])

    def _credit(self, track_id: int, artists: list[Credit]) -> None:
        self._conn.execute("delete from track_artists where track_id = %s", (track_id,))
        for position, credit in enumerate(artists):
            artist_id = upsert(self._conn, ARTISTS, artist_row(credit))
            if credit.apple_id:
                self._conn.execute(UPSERT_ARTIST_ID, (artist_id, APPLE_MUSIC, credit.apple_id))
            self._conn.execute(INSERT_CREDIT, (track_id, artist_id, position))


TRACK_LEADS = """
select distinct on (t.id) t.id, t.version_key, lead.name, t.title from tracks t
left join track_artists credit on credit.track_id = t.id
left join artists lead on lead.id = credit.artist_id
order by t.id, credit.position, credit.artist_id
"""
KEYS_CHECK_VALIDATED = "select convalidated from pg_constraint where conname = 'tracks_keys_set'"


def fill_missing_keys(conn: Connection) -> None:
    """For tracks written before every load set these, whose runs may never load again."""
    missing = conn.execute(
        "select id, isrc, artist, title from tracks where recording is null or song_key is null"
    ).fetchall()
    for track_id, isrc, artist, title in missing:
        track = Track(key="", isrc=isrc, artist=artist, title=title)
        conn.execute(
            "update tracks set recording = %s, song_key = %s where id = %s",
            (recording_key(track), song_key(track), track_id),
        )
    if conn.execute(KEYS_CHECK_VALIDATED).fetchone() == (False,):
        conn.execute("alter table tracks validate constraint tracks_keys_set")


def rekey_versions(conn: Connection) -> None:
    """Every track, every load, from its first stored credit, so a key never lags behind a
    renamed artist or a merge. A track with no credit gets none; its recording is grouped
    through the copies that have one."""
    changed = [
        (key, track_id)
        for track_id, stored, lead, title in conn.execute(TRACK_LEADS).fetchall()
        if (key := version_key(Credit("", lead) if lead else None, title)) != stored
    ]
    with conn.cursor() as cursor:
        cursor.executemany("update tracks set version_key = %s where id = %s", changed)


def merge_duplicates(conn: Connection) -> None:
    for statement in (ADOPT_RECORDINGS, MOVE_CREDITS_TO_IDENTIFIED, DROP_MERGED, DROP_UNCREDITED):
        conn.execute(statement)
