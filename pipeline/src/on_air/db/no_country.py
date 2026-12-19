from typing import NamedTuple

from psycopg import Connection

NO_COUNTRY = """
    select a.name, x.external_id, count(distinct t.recording)::int as songs
    from artists a
    join track_artists ta on ta.artist_id = a.id
    join tracks t on t.id = ta.track_id
    left join artist_external_ids x on x.artist_id = a.id and x.provider = %s
    where a.country is null
    group by a.id, a.name, x.external_id
    order by songs desc, a.name, a.id
"""


class NoCountry(NamedTuple):
    name: str
    # The artist's id at the service asked about, when it knows the artist but no place.
    external_id: str | None
    songs: int


def artists_without_country(conn: Connection, service: str) -> list[NoCountry]:
    """Credited artists with no country, those with the most songs first."""
    return [NoCountry(*row) for row in conn.execute(NO_COUNTRY, (service,)).fetchall()]
