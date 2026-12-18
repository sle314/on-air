from collections import defaultdict
from collections.abc import Mapping

from psycopg import Connection

from audio_scraper.catalog.facts import ArtistFacts
from audio_scraper.db.rows import APPLE_MUSIC

CREDITED_NAME_KEYS = """
    select distinct a.id, a.key, a.name_key from artists a
    join track_artists ta on ta.artist_id = a.id
"""
STORED_FACTS = """
    select a.id, a.name, a.country, x.provider, x.external_id from artists a
    left join artist_external_ids x on x.artist_id = a.id and x.provider <> %s
    where a.country is not null or x.provider is not null
"""
MOVE_CREDITS_TO_SURVIVOR = """
    insert into track_artists (track_id, artist_id, position)
    select track_id, %(kept)s, position from track_artists where artist_id = any(%(merged)s)
    on conflict (track_id, artist_id) do update
    set position = least(track_artists.position, excluded.position)
"""


def merge_namesakes(conn: Connection, artists: Mapping[int, ArtistFacts]) -> dict[int, ArtistFacts]:
    """Makes one artist of those with the same name, as a service may list one band under
    two ids (say, once more for its reissues), unless outside facts tell them apart.
    Returns the facts by artist, the merged ones left out."""
    by_name: defaultdict[str, list[tuple[int, str]]] = defaultdict(list)
    for artist_id, key, folded in conn.execute(CREDITED_NAME_KEYS).fetchall():
        by_name[folded].append((artist_id, key))
    kept = dict(artists)
    for namesakes in by_name.values():
        if len(namesakes) == 1 or len(_musicbrainz_ids(namesakes, artists)) > 1:
            continue
        ranked = sorted(namesakes, key=lambda found: _rank(found, artists))
        survivor = ranked[0][0]
        merged = [artist_id for artist_id, _ in ranked[1:]]
        conn.execute(MOVE_CREDITS_TO_SURVIVOR, {"kept": survivor, "merged": merged})
        conn.execute("delete from artists where id = any(%s)", (merged,))
        facts = next((artists[i] for i, _ in ranked if i in artists), None)
        for artist_id in merged:
            kept.pop(artist_id, None)
        if facts:
            kept[survivor] = facts
    return kept


def stored_facts(conn: Connection) -> dict[int, ArtistFacts]:
    """The facts an earlier load set on each artist, so namesakes merge as they did then."""
    found: dict[int, ArtistFacts] = {}
    for artist_id, name, country, provider, external_id in conn.execute(
        STORED_FACTS, (APPLE_MUSIC,)
    ).fetchall():
        known = found.get(artist_id) or ArtistFacts(name=name, country=country)
        ids = {**known.ids, provider: external_id} if provider else known.ids
        found[artist_id] = known.model_copy(update={"ids": ids})
    return found


def _musicbrainz_ids(
    namesakes: list[tuple[int, str]], artists: Mapping[int, ArtistFacts]
) -> set[str]:
    return {
        mbid
        for artist_id, _ in namesakes
        if artist_id in artists and (mbid := artists[artist_id].ids.get("musicbrainz"))
    }


def _rank(found: tuple[int, str], artists: Mapping[int, ArtistFacts]) -> tuple[bool, bool, str]:
    """Keeps the artist outside services know best, then the one with the lowest key, so the
    same one is kept on every load."""
    artist_id, key = found
    facts = artists.get(artist_id)
    return (facts is None, not (facts and facts.ids.get("musicbrainz")), key)
