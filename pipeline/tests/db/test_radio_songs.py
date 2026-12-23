import psycopg
from tests.factories import listed, released, write_run

from on_air.config import Settings
from on_air.db.load import load_all
from on_air.db.radio_songs import radio_songs


def test_radio_songs_are_the_recordings_that_aired_with_their_lead_artist_and_plays(
    conn: psycopg.Connection, settings: Settings
) -> None:
    first = released("a", "Queen", "Somebody To Love", isrc="GBUM71405411")
    second = released("b", "Khruangbin", "Texas Sun", isrc="USAT21200001")
    plays = [
        first.model_copy(update={"start_s": 0, "end_s": 60}),
        second.model_copy(update={"start_s": 200, "end_s": 260}),
        first.model_copy(update={"start_s": 600, "end_s": 660}),
    ]
    write_run(settings, listed(11), plays)
    load_all(conn, settings)
    found = {(s.artist, s.title, s.plays, s.artist_mbids) for s in radio_songs(conn)}
    assert found == {
        ("Queen", "Somebody To Love", 2, frozenset()),
        ("Khruangbin", "Texas Sun", 1, frozenset()),
    }
