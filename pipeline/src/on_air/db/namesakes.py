from collections import Counter, defaultdict
from collections.abc import Callable, Mapping
from typing import NamedTuple

from psycopg import Connection

from on_air.catalog.facts import ArtistFacts
from on_air.db.slugs import hand_over_artist_slugs

type Namesake = tuple[int, str]
type Namesakes = list[Namesake]
type ToldApart = Callable[[Namesakes], bool]
# Lowest first is kept, so the same artist is kept on every load.
type Rank = Callable[[Namesake], tuple[bool, bool, str]]

CREDITED_NAME_KEYS = """
    select distinct a.id, a.key, a.name_key from artists a
    join track_artists ta on ta.artist_id = a.id
"""
# One row per track: two merged namesakes credited on one track would otherwise make the
# upsert touch the same row twice, which Postgres refuses.
MOVE_CREDITS_TO_SURVIVOR = """
    insert into track_artists (track_id, artist_id, position)
    select track_id, %(kept)s, min(position) from track_artists
    where artist_id = any(%(merged)s)
    group by track_id
    on conflict (track_id, artist_id) do update
    set position = least(track_artists.position, excluded.position)
"""

# Credited artists sharing a folded name with another, as the loads kept them apart.
SAME_NAMED = """
    select a.name, a.slug, x.external_id, count(distinct t.recording)::int as songs
    from artists a
    join track_artists ta on ta.artist_id = a.id
    join tracks t on t.id = ta.track_id
    left join artist_external_ids x on x.artist_id = a.id and x.provider = %s
    where a.name_key in (
        select a2.name_key from artists a2
        where exists (select from track_artists c where c.artist_id = a2.id)
        group by a2.name_key having count(*) > 1
    )
    group by a.id, a.name, a.name_key, a.slug, x.external_id
    order by a.name_key, songs desc, a.slug
"""


class SameNamed(NamedTuple):
    name: str
    slug: str
    # The artist's id at the service that told it apart from its namesakes.
    external_id: str | None
    songs: int


def same_named_artists(conn: Connection, service: str) -> list[SameNamed]:
    """Artists kept apart from a namesake, grouped by name, the most songs first in each."""
    return [SameNamed(*row) for row in conn.execute(SAME_NAMED, (service,)).fetchall()]


def merge_namesakes(conn: Connection, artists: Mapping[int, ArtistFacts]) -> dict[int, ArtistFacts]:
    """Makes one artist of those with the same name, as a service may list one band under
    two ids (say, once more for its reissues), unless outside facts tell them apart.
    Returns the facts by artist, the merged ones left out."""

    def musicbrainz_tells_apart(namesakes: Namesakes) -> bool:
        mbids = {
            mbid
            for artist_id, _ in namesakes
            if artist_id in artists and (mbid := artists[artist_id].ids.get("musicbrainz"))
        }
        return len(mbids) > 1

    def best_known(found: Namesake) -> tuple[bool, bool, str]:
        artist_id, key = found
        facts = artists.get(artist_id)
        return (facts is None, not (facts and facts.ids.get("musicbrainz")), key)

    kept = dict(artists)
    for survivor, merged in _merge(conn, musicbrainz_tells_apart, best_known):
        facts = next((kept[i] for i in (survivor, *merged) if i in kept), None)
        for artist_id in merged:
            kept.pop(artist_id, None)
        if facts:
            kept[survivor] = facts
    return kept


def merge_namesakes_again(conn: Connection, names_before: Mapping[int, str]) -> None:
    """Makes one artist again of namesakes an earlier load merged, which every load brings
    back by their credit as new rows. Artists there before this load under one name are ones
    the last load kept apart; stored facts can't show that, as an id another artist already
    holds is not stored twice. Two that only share a name since a rename this load are merged.
    names_before is each artist's folded name before this load."""

    def kept_apart_before(namesakes: Namesakes) -> bool:
        names = Counter(names_before[i] for i, _ in namesakes if i in names_before)
        return any(count > 1 for count in names.values())

    def kept_before(found: Namesake) -> tuple[bool, bool, str]:
        artist_id, key = found
        return (artist_id not in names_before, False, key)

    _merge(conn, kept_apart_before, kept_before)


def _merge(conn: Connection, told_apart: ToldApart, rank: Rank) -> list[tuple[int, list[int]]]:
    """Each surviving artist with the namesakes merged into it."""
    by_name: defaultdict[str, Namesakes] = defaultdict(list)
    for artist_id, key, folded in conn.execute(CREDITED_NAME_KEYS).fetchall():
        by_name[folded].append((artist_id, key))
    done = []
    for namesakes in by_name.values():
        if len(namesakes) == 1 or told_apart(namesakes):
            continue
        ranked = sorted(namesakes, key=rank)
        done.append((ranked[0][0], [artist_id for artist_id, _ in ranked[1:]]))
    hand_over_artist_slugs(conn, [(gone, kept) for kept, merged in done for gone in merged])
    for survivor, merged in done:
        conn.execute(MOVE_CREDITS_TO_SURVIVOR, {"kept": survivor, "merged": merged})
    if done:
        every = [artist_id for _, merged in done for artist_id in merged]
        conn.execute("delete from artists where id = any(%s)", (every,))
    return done
