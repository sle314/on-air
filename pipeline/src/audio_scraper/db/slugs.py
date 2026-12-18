import re
from collections.abc import Sequence
from collections.abc import Set as AbstractSet

from psycopg import Connection

ARTIST_SLUGS = "select id, name_key, slug from artists order by key"
DROP_SLUGS_OF_GONE_RECORDINGS = """
    delete from recording_slugs s
    where not exists (select from recordings r where r.recording = s.recording)
"""
RECORDING_SLUGS = """
    select r.recording, display.song_key, s.slug from recordings r
    join tracks display on display.id = r.track_id
    left join recording_slugs s on s.recording = r.recording
    order by r.recording
"""


def slug_of(folded: str, fallback: str) -> str:
    """A folded name or "artist|title" key as an address part: "nick-cave-the-bad-seeds"."""
    return "-".join(re.split(r"[\s|]+", folded.strip(" |"))) or fallback


def unique_slugs(named: Sequence[tuple[str, str | None]], fallback: str) -> list[str]:
    """Each (folded name, slug it has) its slug, in order: the one it has, so an address never
    moves, else its name's, or "-2", "-3" and so on when that is taken. Callers pass names in a
    fixed order so namesakes arriving in one load are numbered the same way every time."""
    held = {slug for _, slug in named if slug}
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


def set_slugs(conn: Connection) -> None:
    """Gives artists and recordings without a slug one; those that have one keep it."""
    artists = conn.execute(ARTIST_SLUGS).fetchall()
    slugs = unique_slugs([(name, slug) for _, name, slug in artists], "artist")
    with conn.cursor() as cursor:
        cursor.executemany(
            "update artists set slug = %s where id = %s",
            [
                (new, artist_id)
                for (artist_id, _, had), new in zip(artists, slugs, strict=True)
                if not had
            ],
        )
    conn.execute(DROP_SLUGS_OF_GONE_RECORDINGS)
    recordings = conn.execute(RECORDING_SLUGS).fetchall()
    slugs = unique_slugs([(key, slug) for _, key, slug in recordings], "song")
    with conn.cursor() as cursor:
        cursor.executemany(
            "insert into recording_slugs (recording, slug) values (%s, %s)",
            [
                (recording, new)
                for (recording, _, had), new in zip(recordings, slugs, strict=True)
                if not had
            ],
        )
