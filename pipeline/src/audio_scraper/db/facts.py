from collections import defaultdict
from collections.abc import Mapping
from datetime import date

from psycopg import Connection

from audio_scraper.catalog.countries import release_day, song_countries
from audio_scraper.catalog.credits import name_key
from audio_scraper.catalog.facts import ArtistFacts, ArtistImage, KnownFacts, SongFacts, id_keys
from audio_scraper.db.catalog import UPSERT_TRACK_ID

CREDITS = """
    select t.id, t.isrc, a.id, a.name from tracks t
    join track_artists ta on ta.track_id = t.id
    join artists a on a.id = ta.artist_id
    where t.isrc is not null
    order by t.id, ta.position
"""
INSERT_ARTIST_ID = (
    "insert into artist_external_ids (artist_id, provider, external_id) values (%s, %s, %s)"
    " on conflict do nothing"
)
RECORDING_STATES = """
    select t.recording, t.first_released, a.country from tracks t
    left join track_artists ta on ta.track_id = t.id
    left join artists a on a.id = ta.artist_id
"""


INSERT_IMAGE = """
    insert into artist_images (artist_id, url, page_url, source, author, licence, licence_url)
    values (%s, %s, %s, %s, %s, %s, %s)
"""


def apply_facts(conn: Connection, facts: KnownFacts) -> None:
    """Sets what outside services know on our tracks and artists, then works out each
    recording's countries. Everything is set again from the saved answers, so a load is
    repeatable."""
    credited: defaultdict[tuple[int, str], list[tuple[int, str]]] = defaultdict(list)
    for track_id, isrc, artist_id, name in conn.execute(CREDITS).fetchall():
        credited[track_id, isrc].append((artist_id, name))
    conn.execute("update tracks set first_released = null")
    conn.execute("update artists set country = null")
    conn.execute("delete from artist_images")
    artists: dict[int, ArtistFacts] = {}
    for (track_id, isrc), ours in credited.items():
        song = facts.songs.get(isrc)
        if song is None:
            continue
        conn.execute(
            "update tracks set first_released = %s where id = %s",
            (song.first_released, track_id),
        )
        for service, external_id in song.ids.items():
            conn.execute(UPSERT_TRACK_ID, (track_id, service, "recording", external_id))
        for artist_id, theirs in _matched(ours, song):
            for service, external_id in theirs.ids.items():
                conn.execute(INSERT_ARTIST_ID, (artist_id, service, external_id))
            artists.setdefault(artist_id, theirs)
    for artist_id, theirs in artists.items():
        if theirs.country:
            conn.execute(
                "update artists set country = %s where id = %s", (theirs.country, artist_id)
            )
        if image := _image_of(theirs, facts.images):
            conn.execute(
                INSERT_IMAGE,
                (
                    artist_id,
                    image.url,
                    image.page_url,
                    image.source,
                    image.author,
                    image.licence,
                    image.licence_url,
                ),
            )
    _set_recording_countries(conn)


def _matched(ours: list[tuple[int, str]], song: SongFacts) -> list[tuple[int, ArtistFacts]]:
    """Our credited artists with the outside artist each one is: by name, or by place in the
    credits when both list as many artists (names written in another script differ)."""
    theirs = {name_key(artist.name): artist for artist in song.artists}
    by_place = len(ours) == len(song.artists)
    found = []
    for place, (artist_id, name) in enumerate(ours):
        artist = theirs.get(name_key(name))
        if artist is None and by_place:
            artist = song.artists[place]
        if artist:
            found.append((artist_id, artist))
    return found


def _image_of(artist: ArtistFacts, images: Mapping[str, ArtistImage]) -> ArtistImage | None:
    return next((images[key] for key in id_keys(artist.ids) if key in images), None)


def _set_recording_countries(conn: Connection) -> None:
    states: defaultdict[str, set[str]] = defaultdict(set)
    released: dict[str, date] = {}
    for recording, first_released, country in conn.execute(RECORDING_STATES).fetchall():
        if country:
            states[recording].add(country)
        day = release_day(first_released)
        if day and (recording not in released or day < released[recording]):
            released[recording] = day
    conn.execute("delete from recording_countries")
    rows = [
        (recording, country, former)
        for recording, found in states.items()
        for country, former in song_countries(found, released.get(recording)).items()
    ]
    with conn.cursor() as cursor:
        cursor.executemany(
            "insert into recording_countries (recording, country, former) values (%s, %s, %s)",
            rows,
        )
