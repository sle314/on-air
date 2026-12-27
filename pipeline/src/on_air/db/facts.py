from collections import defaultdict
from collections.abc import Mapping, Sequence
from datetime import date

from psycopg import Connection

from on_air.catalog.countries import release_day, song_countries
from on_air.catalog.facts import (
    ArtistFacts,
    ArtistImage,
    KnownFacts,
    SongCover,
    SongFacts,
    id_keys,
)
from on_air.catalog.musicbrainz import SERVICE as MUSICBRAINZ
from on_air.db.catalog import UPSERT_TRACK_ID
from on_air.db.namesakes import merge_namesakes
from on_air.db.rows import APPLE_MUSIC
from on_air.domain.text import artist_match_key, name_key, written_in_latin

# Shorter starts, such as "the" or "da", are shared by unrelated names.
MIN_SHARED_START = 3
CREDITS = """
    select t.id, t.key, a.id, a.name from tracks t
    join track_artists ta on ta.track_id = t.id
    join artists a on a.id = ta.artist_id
    order by t.id, ta.position
"""
INSERT_ARTIST_ID = (
    "insert into artist_external_ids (artist_id, provider, external_id) values (%s, %s, %s)"
    " on conflict do nothing"
)
CREDITED_ARTISTS = """
    select distinct a.id, a.name from artists a join track_artists ta on ta.artist_id = a.id
"""
RELEASES_OF_ARTISTS = """
    select distinct ta.artist_id, first.released from track_artists ta
    join tracks t on t.id = ta.track_id
    join (
        select recording, min(first_released) as released from tracks group by recording
    ) first on first.recording = t.recording
    where first.released is not null
"""
RECORDING_STATES = """
    select t.recording, t.first_released, a.id, a.country from tracks t
    left join track_artists ta on ta.track_id = t.id
    left join artists a on a.id = ta.artist_id
"""


INSERT_COVER = """
    insert into recording_covers (recording, url, page_url, source) values (%s, %s, %s, %s)
    on conflict (recording) do nothing
"""
INSERT_IMAGE = """
    insert into artist_images
        (artist_id, url, kind, page_url, source, author, licence, licence_url)
    values (%s, %s, %s, %s, %s, %s, %s, %s)
"""


def apply_facts(conn: Connection, facts: KnownFacts) -> None:
    """Sets what outside services know on our tracks and artists, makes one artist of
    namesakes nothing tells apart, then works out each recording's and artist's countries.
    Everything is set again from the saved answers, so a load is repeatable."""
    conn.execute("update tracks set first_released = null, first_released_in = null")
    conn.execute("update artists set country = null")
    conn.execute("delete from artist_images")
    conn.execute("delete from recording_covers")
    # Every id but Apple Music's, which scans give, comes from the facts.
    conn.execute("delete from artist_external_ids where provider <> %s", (APPLE_MUSIC,))
    conn.execute("delete from track_external_ids where provider <> %s", (APPLE_MUSIC,))
    artists = _tie_songs(conn, facts)
    credited = conn.execute(CREDITED_ARTISTS).fetchall()
    # A namesake already tied by its own songs is told apart from ours by the namesake step.
    tied_names = {artist_match_key(name) for artist_id, name in credited if artist_id in artists}
    named_on_songs = _named_on_songs(facts)
    for artist_id, name in credited:
        theirs = facts.artists.get(name_key(name))
        if theirs is None and artist_match_key(name) not in tied_names:
            theirs = named_on_songs.get(artist_match_key(name))
        if artist_id not in artists and theirs:
            artists[artist_id] = theirs
        known = artists.get(artist_id)
        if country := facts.countries.get(name_key(name)) or _place_of(known, facts.places):
            known = known or ArtistFacts(name=name)
            artists[artist_id] = known.model_copy(update={"country": country})
    artists = merge_namesakes(conn, artists)
    for artist_id, theirs in artists.items():
        _set_artist(conn, artist_id, theirs, _image_of(theirs, facts.images))
    names = dict(credited)
    also_in = {
        artist_id: more
        for artist_id in artists
        if (more := facts.also_in.get(name_key(names.get(artist_id, ""))))
    }
    _set_recording_countries(conn, also_in)
    began = {
        artist_id: day
        for artist_id, theirs in artists.items()
        if (day := release_day(theirs.began))
    }
    _set_artist_countries(conn, began, also_in)
    _set_covers(conn, facts)


def _set_covers(conn: Connection, facts: KnownFacts) -> None:
    """A recording takes the cover of its first copy that has one."""
    rows = [
        (recording, cover.url, cover.page_url, cover.source)
        for key, recording in conn.execute(
            "select key, recording from tracks where recording is not null order by id"
        ).fetchall()
        if (song := facts.songs.get(key)) and (cover := _cover_of(song, facts.covers))
    ]
    with conn.cursor() as cursor:
        cursor.executemany(INSERT_COVER, rows)


def _cover_of(song: SongFacts, covers: Mapping[str, SongCover]) -> SongCover | None:
    return next((covers[key] for key in id_keys(song.ids) if key in covers), None)


def _named_on_songs(facts: KnownFacts) -> dict[str, ArtistFacts]:
    """The artists songs' facts name, by match key, where the name means one artist: one
    credited on our own songs under another credit ("Sharon Jones" on songs credited to her
    band) or only live is never asked about by name, as a song already named it."""
    found: defaultdict[str, dict[str, ArtistFacts]] = defaultdict(dict)
    for song in facts.songs.values():
        for artist in song.artists:
            if mbid := artist.ids.get(MUSICBRAINZ):
                found[artist_match_key(artist.name)][mbid] = artist
    return {key: next(iter(one.values())) for key, one in found.items() if len(one) == 1}


def _tie_songs(conn: Connection, facts: KnownFacts) -> dict[int, ArtistFacts]:
    """Sets each known song's facts, and ties our artists credited on it to theirs."""
    credited: defaultdict[tuple[int, str], list[tuple[int, str]]] = defaultdict(list)
    for track_id, key, artist_id, name in conn.execute(CREDITS).fetchall():
        credited[track_id, key].append((artist_id, name))
    artists: dict[int, ArtistFacts] = {}
    for (track_id, key), ours in credited.items():
        song = facts.songs.get(key)
        if song is None:
            continue
        conn.execute(
            "update tracks set first_released = %s, first_released_in = %s where id = %s",
            (song.first_released, song.first_released_in, track_id),
        )
        for service, external_id in song.ids.items():
            conn.execute(UPSERT_TRACK_ID, (track_id, service, "recording", external_id))
        for artist_id, theirs in _matched(ours, song):
            artists.setdefault(artist_id, theirs)
    return artists


def _set_artist(
    conn: Connection, artist_id: int, theirs: ArtistFacts, image: ArtistImage | None
) -> None:
    for service, external_id in theirs.ids.items():
        conn.execute(INSERT_ARTIST_ID, (artist_id, service, external_id))
    if theirs.country:
        conn.execute("update artists set country = %s where id = %s", (theirs.country, artist_id))
    if image:
        conn.execute(
            INSERT_IMAGE,
            (
                artist_id,
                image.url,
                image.kind,
                image.page_url,
                image.source,
                image.author,
                image.licence,
                image.licence_url,
            ),
        )


def _matched(ours: list[tuple[int, str]], song: SongFacts) -> list[tuple[int, ArtistFacts]]:
    """Our credited artists with the outside artist each one is: by name, or by place in the
    credits when both list as many artists, no other of ours took that one by name, and the
    two names may be one artist's."""
    place_of = {artist_match_key(a.name): place for place, a in enumerate(song.artists)}
    named = [place_of.get(artist_match_key(name)) for _, name in ours]
    by_place = len(ours) == len(song.artists)

    found = []
    for place, ((artist_id, name), by_name) in enumerate(zip(ours, named, strict=True)):
        theirs = by_name
        if (
            by_name is None
            and by_place
            and place not in named
            and _may_be_one(name, song.artists[place].name)
        ):
            theirs = place
        if theirs is not None:
            found.append((artist_id, song.artists[theirs]))
    return found


def _may_be_one(ours: str, theirs: str) -> bool:
    """Names written in different scripts ("Молчат Дома", "Molchat Doma"), or sharing a word
    or its start ("Kae Tempest", "Kate Tempest"; "Yaz", "Yazoo"): not two names in one script
    with nothing in common, as a duo credited where the store names one of its members."""
    if written_in_latin(ours) != written_in_latin(theirs):
        return True
    one, other = artist_match_key(ours).split(), artist_match_key(theirs).split()
    if "".join(one) == "".join(other):
        return True
    return any(
        min(len(a), len(b)) >= MIN_SHARED_START and (a.startswith(b) or b.startswith(a))
        for a in one
        for b in other
    )


def _place_of(artist: ArtistFacts | None, places: Mapping[str, str]) -> str | None:
    """The state another source gives an artist its own facts place nowhere."""
    if artist is None or artist.country:
        return None
    return next((places[key] for key in id_keys(artist.ids) if key in places), None)


def _image_of(artist: ArtistFacts, images: Mapping[str, ArtistImage]) -> ArtistImage | None:
    return next((images[key] for key in id_keys(artist.ids) if key in images), None)


def _set_recording_countries(conn: Connection, also_in: Mapping[int, Sequence[str]]) -> None:
    """also_in are more states of artists that belong to several, by artist."""
    states: defaultdict[str, set[str]] = defaultdict(set)
    released: dict[str, date] = {}
    for recording, first_released, artist_id, country in conn.execute(RECORDING_STATES).fetchall():
        if country:
            states[recording] |= {country, *also_in.get(artist_id, ())}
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


def _set_artist_countries(
    conn: Connection, began: Mapping[int, date], also_in: Mapping[int, Sequence[str]]
) -> None:
    """Each artist's states today, plus a former state it began in or released songs in: its
    own states', never a co-credited artist's."""
    released: defaultdict[int, set[str]] = defaultdict(set)
    for artist_id, first_released in conn.execute(RELEASES_OF_ARTISTS).fetchall():
        released[artist_id].add(first_released)
    conn.execute("delete from artist_countries")
    rows = []
    for artist_id, state in conn.execute(
        "select id, country from artists where country is not null"
    ).fetchall():
        states = {state, *also_in.get(artist_id, ())}
        countries = song_countries(states, began.get(artist_id))
        for first_released in released[artist_id]:
            countries |= {
                country: former
                for country, former in song_countries(states, release_day(first_released)).items()
                if former
            }
        rows += [(artist_id, country, former) for country, former in countries.items()]
    with conn.cursor() as cursor:
        cursor.executemany(
            "insert into artist_countries (artist_id, country, former) values (%s, %s, %s)", rows
        )
