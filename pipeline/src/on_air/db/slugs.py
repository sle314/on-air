from collections.abc import Mapping, Sequence
from collections.abc import Set as AbstractSet

from psycopg import Connection

from on_air.domain.text import words

# A row without a slug takes back the one its key held before it was deleted, if still free.
ARTIST_SLUGS = """
    select distinct on (a.key) a.id, a.name_key, a.slug, back.slug from artists a
    left join retired_slugs back on a.slug is null and back.kind = 'artist' and back.was = a.key
        and not exists (select from artists holder where holder.slug = back.slug)
    order by a.key, back.slug
"""
RECORDING_SLUGS = """
    select distinct on (r.recording) r.recording, display.song_key, s.slug, back.slug
    from recordings r
    join tracks display on display.id = r.track_id
    left join recording_slugs s on s.recording = r.recording
    left join retired_slugs back on s.slug is null and back.kind = 'song'
        and back.was = r.recording
        and not exists (select from recording_slugs holder where holder.slug = back.slug)
    order by r.recording, back.slug
"""
TRACK_RECORDINGS = "select id, recording from tracks where recording is not null"
RETIRED = "select slug from retired_slugs where kind = %s"
GONE_RECORDINGS = """
    select s.recording from recording_slugs s
    where not exists (select from recordings r where r.recording = s.recording)
"""
RECORDINGS_WITHOUT_SLUG = """
    select t.id, t.recording from tracks t
    where t.id = any(%s)
        and not exists (select from recording_slugs s where s.recording = t.recording)
        and not exists (
            select from retired_slugs back where back.kind = 'song' and back.was = t.recording
                and not exists (select from recording_slugs holder where holder.slug = back.slug)
        )
"""
DROP_SLUGS_OF_GONE_RECORDINGS = """
    delete from recording_slugs s
    where not exists (select from recordings r where r.recording = s.recording)
"""
HANDABLE_ARTIST_SLUGS = """
    select heir.id, gone.id, gone.slug
    from unnest(%s::bigint[], %s::bigint[]) with ordinality as merge (gone, heir, rank)
    join artists gone on gone.id = merge.gone
    join artists heir on heir.id = merge.heir
    where gone.slug is not null and heir.slug is null
        and not exists (
            select from retired_slugs back where back.kind = 'artist' and back.was = heir.key
                and not exists (select from artists holder where holder.slug = back.slug)
        )
    order by merge.rank
"""


def slug_of(folded: str, fallback: str) -> str:
    """A folded name or "artist|title" key as an address part: "nick-cave-the-bad-seeds".
    Only its words, so a name without any ("!!!") takes the fallback."""
    return "-".join(words(folded).split()) or fallback


def unique_slugs(
    named: Sequence[tuple[str, str | None]],
    fallback: str,
    retired: AbstractSet[str] = frozenset(),
) -> list[str]:
    """Each (folded name, slug it has) its slug, in order: the one it has, so an address never
    moves, else its name's, or "-2", "-3" and so on when that is taken now or was once. Callers
    pass names in a fixed order so namesakes arriving in one load are numbered the same way."""
    held = set(retired) | {slug for _, slug in named if slug}
    wanted = {slug_of(name, fallback) for name, slug in named if not slug}
    slugs = []
    for name, had in named:
        slug = had or _free_slug(slug_of(name, fallback), held, wanted)
        held.add(slug)
        slugs.append(slug)
    return slugs


def _free_slug(base: str, held: AbstractSet[str], wanted: AbstractSet[str]) -> str:
    slug, number = base, 1
    # A numbered slug another new name spells out plainly is left to that name.
    while slug in held or (slug != base and slug in wanted):
        number += 1
        slug = f"{base}-{number}"
    return slug


def hand_over_artist_slugs(conn: Connection, merged_into: Sequence[tuple[int, int]]) -> None:
    """Gives each (merged artist, artist kept) survivor without a slug, nor one of its own to
    take back, the slug of the first artist merged into it, so the old address leads to it.
    Call before deleting the merged."""
    if not merged_into:
        return
    gone, heirs = [g for g, _ in merged_into], [h for _, h in merged_into]
    handed: dict[int, tuple[int, str]] = {}
    for heir, gone_id, slug in conn.execute(HANDABLE_ARTIST_SLUGS, (gone, heirs)).fetchall():
        handed.setdefault(heir, (gone_id, slug))
    if not handed:
        return
    given_up = [gone_id for gone_id, _ in handed.values()]
    conn.execute("update artists set slug = null where id = any(%s)", (given_up,))
    with conn.cursor() as cursor:
        cursor.executemany(
            "update artists set slug = %s where id = %s",
            [(slug, heir) for heir, (_, slug) in handed.items()],
        )


def set_slugs(conn: Connection, recordings_before: Mapping[int, str]) -> None:
    """Gives artists and recordings without a slug one; those that have one keep it. A
    recording gone since recordings_before (each track's then) hands its slug to the one
    its tracks became; slugs of the rest are retired, never to be given to another."""
    _set_artist_slugs(conn)
    _hand_over_recording_slugs(conn, recordings_before)
    conn.execute(DROP_SLUGS_OF_GONE_RECORDINGS)
    _set_recording_slugs(conn)


def _set_artist_slugs(conn: Connection) -> None:
    artists = conn.execute(ARTIST_SLUGS).fetchall()
    named = [(name, slug or back) for _, name, slug, back in artists]
    slugs = unique_slugs(named, "artist", _retired(conn, "artist"))
    with conn.cursor() as cursor:
        cursor.executemany(
            "update artists set slug = %s where id = %s",
            [
                (new, artist_id)
                for (artist_id, _, had, _), new in zip(artists, slugs, strict=True)
                if not had
            ],
        )


def _hand_over_recording_slugs(conn: Connection, recordings_before: Mapping[int, str]) -> None:
    gone = {recording for (recording,) in conn.execute(GONE_RECORDINGS).fetchall()}
    tracks = [track_id for track_id, recording in recordings_before.items() if recording in gone]
    if not tracks:
        return
    became: dict[str, set[str]] = {}
    for track_id, recording in conn.execute(RECORDINGS_WITHOUT_SLUG, (tracks,)).fetchall():
        became.setdefault(recordings_before[track_id], set()).add(recording)
    moves: list[tuple[str, str]] = []
    claimed: set[str] = set()
    for was in sorted(became):
        heir = next((r for r in sorted(became[was]) if r not in claimed), None)
        if heir:
            claimed.add(heir)
            moves.append((heir, was))
    with conn.cursor() as cursor:
        cursor.executemany("update recording_slugs set recording = %s where recording = %s", moves)


def _set_recording_slugs(conn: Connection) -> None:
    recordings = conn.execute(RECORDING_SLUGS).fetchall()
    named = [(key, slug or back) for _, key, slug, back in recordings]
    slugs = unique_slugs(named, "song", _retired(conn, "song"))
    with conn.cursor() as cursor:
        cursor.executemany(
            "insert into recording_slugs (recording, slug) values (%s, %s)",
            [
                (recording, new)
                for (recording, _, had, _), new in zip(recordings, slugs, strict=True)
                if not had
            ],
        )


def _retired(conn: Connection, kind: str) -> set[str]:
    return {slug for (slug,) in conn.execute(RETIRED, (kind,)).fetchall()}
