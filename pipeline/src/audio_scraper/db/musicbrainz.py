from collections import defaultdict
from datetime import date

from psycopg import Connection

from audio_scraper.catalog.countries import release_day, song_countries
from audio_scraper.catalog.credits import name_key
from audio_scraper.catalog.musicbrainz import MusicBrainzData, Recording
from audio_scraper.db.catalog import UPSERT_TRACK_ID

MUSICBRAINZ = "musicbrainz"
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


def apply_musicbrainz(conn: Connection, data: MusicBrainzData) -> None:
    """Sets what MusicBrainz knows on our tracks and artists, then works out each recording's
    countries. Everything is set again from the saved answers, so a load is repeatable."""
    credited: defaultdict[tuple[int, str], list[tuple[int, str]]] = defaultdict(list)
    for track_id, isrc, artist_id, name in conn.execute(CREDITS).fetchall():
        credited[track_id, isrc].append((artist_id, name))
    conn.execute("update tracks set first_released = null")
    conn.execute("update artists set country = null")
    states: dict[int, str] = {}
    for (track_id, isrc), ours in credited.items():
        recording = data.recording(isrc)
        if recording is None:
            continue
        conn.execute(
            "update tracks set first_released = %s where id = %s",
            (recording.first_release_date, track_id),
        )
        conn.execute(UPSERT_TRACK_ID, (track_id, MUSICBRAINZ, "recording", recording.id))
        for artist_id, mbid in _matched(ours, recording):
            conn.execute(INSERT_ARTIST_ID, (artist_id, MUSICBRAINZ, mbid))
            if artist_id not in states and (state := data.state(mbid)):
                states[artist_id] = state
    for artist_id, state in states.items():
        conn.execute("update artists set country = %s where id = %s", (state, artist_id))
    _set_recording_countries(conn)


def _matched(ours: list[tuple[int, str]], recording: Recording) -> list[tuple[int, str]]:
    """Our credited artists with the MusicBrainz artist each one is: by name, or by place in
    the credits when both list as many artists (names written in another script differ)."""
    theirs = {name_key(credit.name): credit.artist.id for credit in recording.credits}
    by_place = len(ours) == len(recording.credits)
    found = []
    for place, (artist_id, name) in enumerate(ours):
        mbid = theirs.get(name_key(name))
        if mbid is None and by_place:
            mbid = recording.credits[place].artist.id
        if mbid:
            found.append((artist_id, mbid))
    return found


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
