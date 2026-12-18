from collections.abc import Mapping, Sequence

from psycopg import Connection

from audio_scraper.catalog.credits import Credit, recording_key, song_key, version_key
from audio_scraper.catalog.store import Catalog, fill_missing
from audio_scraper.db.rows import APPLE_MUSIC, artist_row, track_ids, track_row
from audio_scraper.db.slugs import hand_over_artist_slugs
from audio_scraper.db.upsert import ARTISTS, TRACKS, upsert_many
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
MERGED_INTO_IDENTIFIED = f"""
select named.id, same.id from artists named
join lateral ({_SAME_IDENTIFIED_ARTIST}) same on true
where {_NAME_ONLY}
"""  # noqa: S608 - only constant text is interpolated
DROP_MERGED = f"""
delete from artists named
where {_NAME_ONLY} and exists ({_SAME_IDENTIFIED_ARTIST})
"""  # noqa: S608 - only constant text is interpolated
ARTIST_CREDITS = (
    "select c.artist_id, c.track_id, t.recording from track_artists c"
    " join tracks t on t.id = c.track_id"
)
# An artist whose songs all went to a new key, such as a new Apple id, is that artist; a
# namesake credited only on other songs is someone else.
UNCREDITED_INTO_NAMESAKE = """
with credited_before (artist_id, track_id, recording) as (
    select * from unnest(%s::bigint[], %s::bigint[], %s::text[])
)
select gone.id, min(heir.id) from artists gone
join artists heir on heir.name_key = gone.name_key and heir.slug is null
    and exists (
        select from track_artists c
        join tracks t on t.id = c.track_id
        join credited_before was on was.artist_id = gone.id
            and (was.track_id = t.id or was.recording = t.recording)
        where c.artist_id = heir.id
    )
where gone.slug is not null
    and not exists (select from track_artists c where c.artist_id = gone.id)
group by gone.id having count(*) = 1
order by gone.id
"""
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

    def ids_of(self, scanned: Sequence[Track]) -> list[int]:
        """Each scanned song's id, writing at once those new to this load and those a scan
        adds details to."""
        pending: dict[str, Track] = {}
        for track in scanned:
            known = pending.get(track.key) or self._scanned(track.key)
            merged = fill_missing(known, track) if known else track
            if merged != known:
                pending[track.key] = merged
        self._write(pending)
        return [self._written[track.key][0] for track in scanned]

    def _scanned(self, key: str) -> Track | None:
        written = self._written.get(key)
        return written[1] if written else None

    def _write(self, pending: Mapping[str, Track]) -> None:
        if not pending:
            return
        tracks = {key: self._catalog.track(scanned) for key, scanned in pending.items()}
        ids = upsert_many(self._conn, TRACKS, [track_row(track) for track in tracks.values()])
        track_ids_by_key = {key: ids[key,] for key in tracks}
        with self._conn.cursor() as cursor:
            cursor.executemany(
                UPSERT_TRACK_ID,
                [
                    (track_ids_by_key[key], *found)
                    for key, track in tracks.items()
                    for found in track_ids(track)
                ],
            )
        guessed = {key for key, track in tracks.items() if not self._catalog.names_known(track)}
        credited = self._credited([track_ids_by_key[key] for key in guessed])
        credited_as: dict[int, list[Credit]] = {}
        for key, track in tracks.items():
            if key not in guessed or track_ids_by_key[key] not in credited:
                credited_as[track_ids_by_key[key]] = self._catalog.credits(track)
            elif key not in self.kept_credits:
                self.kept_credits.add(key)
                self._kept_since.add(key)
        self._credit(credited_as)
        for key, scanned in pending.items():
            self._before.setdefault(key, self._written.get(key))
            self._written[key] = (track_ids_by_key[key], scanned)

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

    def _credited(self, track_ids: Sequence[int]) -> set[int]:
        """Those of the songs that have any artists credited."""
        if not track_ids:
            return set()
        found = self._conn.execute(
            "select distinct track_id from track_artists where track_id = any(%s)",
            (list(track_ids),),
        ).fetchall()
        return {track_id for (track_id,) in found}

    def _credit(self, credited_as: Mapping[int, list[Credit]]) -> None:
        if not credited_as:
            return
        self._conn.execute(
            "delete from track_artists where track_id = any(%s)", (list(credited_as),)
        )
        every = [credit for artists in credited_as.values() for credit in artists]
        ids = upsert_many(self._conn, ARTISTS, [artist_row(credit) for credit in every])
        with self._conn.cursor() as cursor:
            cursor.executemany(
                UPSERT_ARTIST_ID,
                [(ids[c.key,], APPLE_MUSIC, c.apple_id) for c in every if c.apple_id],
            )
            cursor.executemany(
                INSERT_CREDIT,
                [
                    (track_id, ids[credit.key,], position)
                    for track_id, artists in credited_as.items()
                    for position, credit in enumerate(artists)
                ],
            )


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


def merge_duplicates(
    conn: Connection, credits_before: Sequence[tuple[int, int, str | None]]
) -> None:
    """credits_before is each (artist id, track id, recording) credit before this load."""
    conn.execute(ADOPT_RECORDINGS)
    conn.execute(MOVE_CREDITS_TO_IDENTIFIED)
    hand_over_artist_slugs(conn, conn.execute(MERGED_INTO_IDENTIFIED).fetchall())
    conn.execute(DROP_MERGED)
    columns = (
        [artist_id for artist_id, _, _ in credits_before],
        [track_id for _, track_id, _ in credits_before],
        [recording for _, _, recording in credits_before],
    )
    heirs = conn.execute(UNCREDITED_INTO_NAMESAKE, columns)
    hand_over_artist_slugs(conn, heirs.fetchall())
    conn.execute(DROP_UNCREDITED)
