import re
from collections.abc import Iterable

from psycopg import Connection

ARTIST_NAMES_IN_KEY_ORDER = "select id, name_key from artists order by key"
RECORDING_SONG_KEYS = """
    select r.recording, display.song_key from recordings r
    join tracks display on display.id = r.track_id
    order by r.recording
"""


def slug_of(folded: str, fallback: str) -> str:
    """A folded name or "artist|title" key as an address part: "nick-cave-the-bad-seeds"."""
    return "-".join(re.split(r"[\s|]+", folded.strip(" |"))) or fallback


def unique_slugs(folded: Iterable[str], fallback: str) -> list[str]:
    """One slug per name, in order; a name already taken gets "-2", "-3" and so on. Callers
    pass names in a fixed order so each keeps its address from one load to the next."""
    names = [slug_of(name, fallback) for name in folded]
    taken = set(names)
    seen: set[str] = set()
    slugs = []
    for name in names:
        slug, number = name, 1
        while slug in seen or (slug != name and slug in taken):
            number += 1
            slug = f"{name}-{number}"
        seen.add(slug)
        slugs.append(slug)
    return slugs


def set_slugs(conn: Connection) -> None:
    artists = conn.execute(ARTIST_NAMES_IN_KEY_ORDER).fetchall()
    conn.execute("update artists set slug = null")
    with conn.cursor() as cursor:
        cursor.executemany(
            "update artists set slug = %s where id = %s",
            [
                (slug, artist_id)
                for (artist_id, _), slug in zip(
                    artists, unique_slugs((name for _, name in artists), "artist"), strict=True
                )
            ],
        )
    recordings = conn.execute(RECORDING_SONG_KEYS).fetchall()
    conn.execute("delete from recording_slugs")
    with conn.cursor() as cursor:
        cursor.executemany(
            "insert into recording_slugs (recording, slug) values (%s, %s)",
            zip(
                (recording for recording, _ in recordings),
                unique_slugs((key for _, key in recordings), "song"),
                strict=True,
            ),
        )
