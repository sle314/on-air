from typing import LiteralString

from psycopg import Connection

from on_air.catalog.musicbrainz import SERVICE as MUSICBRAINZ
from on_air.setlists.matching import RadioSong

# Every title a recording aired under, with its lead artist; read only.
RADIO_SONGS: LiteralString = """
    select t.id, t.recording, t.title, a.name,
           coalesce(array_agg(x.external_id) filter (where x.external_id is not null), '{}'),
           aired.plays
    from (select recording, count(*)::int as plays from radio_plays group by recording) aired
    join tracks t on t.recording = aired.recording
        -- Only the song records the radio found: one known from concerts may share it.
        and exists (select from detections d where d.track_id = t.id)
    join track_artists ta on ta.track_id = t.id and ta.position = 0
    join artists a on a.id = ta.artist_id
    left join artist_external_ids x on x.artist_id = a.id and x.provider = %s
    group by t.id, t.recording, t.title, a.name, aired.plays
    order by t.recording, t.id
"""


def radio_songs(conn: Connection) -> list[RadioSong]:
    """Each title of every recording that aired on the radio, to match setlist songs to."""
    return [
        RadioSong(track_id, recording, artist, title, frozenset(mbids), plays)
        for track_id, recording, title, artist, mbids, plays in conn.execute(
            RADIO_SONGS, (MUSICBRAINZ,)
        )
    ]
