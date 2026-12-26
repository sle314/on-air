import logging
from collections import Counter, defaultdict
from dataclasses import dataclass, field

from psycopg import Connection

from on_air.catalog.album_matching import album_song_keys, played_keys
from on_air.catalog.credits import plain_title
from on_air.catalog.musicbrainz import SERVICE as MUSICBRAINZ
from on_air.config import Settings
from on_air.db.catalog import TrackWriter
from on_air.db.radio_songs import radio_songs
from on_air.db.upsert import (
    ALBUMS,
    CITIES,
    LISTED_EPISODES,
    SHOWS,
    TOURS,
    VENUES,
    upsert,
    upsert_many,
)
from on_air.domain.albums import BandAlbums, read_band_albums
from on_air.domain.bands import Band
from on_air.domain.concerts import (
    BandConcerts,
    Concert,
    read_band_concerts,
    read_concerts_by_hand,
)
from on_air.domain.models import Track
from on_air.domain.text import name_key
from on_air.setlists.matching import RadioSongs
from on_air.setlists.songs import credit_of
from on_air.storage import JsonStore, UnreadableArtifactError

LOG = logging.getLogger(__name__)

# Concerts and their places are labelled by the files they load from, which name no service.
SOURCE = "concerts"

# The share of a band's concerts a load deletes, gone from its file, without being told to:
# more is likelier a bad fetch than setlists taken down.
MAX_REMOVED_SHARE = 0.05

INSERT_SET = "insert into event_sets (event_id, number, name, encore) values (%s, %s, %s, %s)"
INSERT_SONG = (
    "insert into event_songs (event_id, position, set_number, track_id, title, artist, tape,"
    " guest, note) values (%s, %s, %s, %s, %s, %s, %s, %s, %s)"
)
INSERT_ALBUM_SONG = (
    "insert into album_songs (album_id, ord, title, title_key) values (%s, %s, %s, %s)"
)
INSERT_ALBUM_SONG_TRACK = (
    "insert into album_song_tracks (album_id, ord, track_id) values (%s, %s, %s)"
)
# Each song played at the band's concerts, by the title the setlist wrote and the one its
# track carries, which for a song the radio aired is the radio's.
PLAYED_TITLES = """
select distinct t.id, s.title, t.title from event_songs s
join events e on e.id = s.event_id
join tracks t on t.id = s.track_id
where e.series_id = %s and not s.tape
"""
# Songs once known only from concerts that no concert plays any more, such as one that now
# joins a recording the radio aired.
DROP_UNPLAYED_LIVE_TRACKS = """
delete from tracks t
where t.key like 'live:%'
    and not exists (select from event_songs s where s.track_id = t.id)
    and not exists (select from detections d where d.track_id = t.id)
"""
LIVE_SERIES = "select id, name, account from series where kind = 'live'"
# The band's artist: the one MusicBrainz knows by the band's id, else its one namesake.
LINK_ARTIST = f"""
update series s set artist_id = coalesce(
    (select min(x.artist_id) from artist_external_ids x
        where x.provider = '{MUSICBRAINZ}' and x.external_id = s.account),
    (select min(a.id) from artists a where a.name_key = %s having count(*) = 1)
)
where s.id = %s
"""  # noqa: S608 - only a constant is interpolated


@dataclass(frozen=True, slots=True)
class Listing:
    """A band's saved concerts, as its file names them."""

    band: Band
    name: str
    concerts: list[Concert]

    @classmethod
    def of(cls, band: Band, saved: BandConcerts) -> Listing:
        return cls(band, saved.band, list(saved.concerts))


@dataclass
class LiveSummary:
    bands: int = 0
    concerts: int = 0
    # Songs played, as counted: neither from tape nor unnamed.
    played: int = 0
    # Bands in bands/ with no saved concerts yet.
    unfetched: list[str] = field(default_factory=list)
    # Bands with a damaged concerts or albums file; what that file feeds stays as last loaded.
    unreadable: list[str] = field(default_factory=list)
    # Concerts gone from a band's file but kept, being too many to delete unasked.
    kept_removed: dict[str, int] = field(default_factory=dict)


def load_bands(
    conn: Connection,
    settings: Settings,
    tracks: TrackWriter,
    *,
    by_hand_only: bool = False,
    accept_removals: bool = False,
) -> LiveSummary:
    """Every band's saved concerts, their sets and songs, each song joined to the recording
    the radio aired when it is one, else a song of its own; run after the radio's songs are
    written, so they can be joined. With by_hand_only, synced concerts are left out."""
    read = read_concerts_by_hand if by_hand_only else read_band_concerts
    radio = RadioSongs(radio_songs(conn))
    summary = LiveSummary()
    for path in sorted(settings.bands_dir.glob("*.toml")):
        band = Band.load(path)
        try:
            saved = read(JsonStore(settings.concerts_dir), band.slug)
        except UnreadableArtifactError:
            LOG.warning("band_concerts_unreadable", extra={"band": band.slug}, exc_info=True)
            summary.unreadable.append(band.slug)
            continue
        if saved is None:
            if not by_hand_only:
                summary.unfetched.append(band.slug)
            continue
        summary.bands += 1
        listing = Listing.of(band, saved)
        series_id = _load_band(
            conn, listing, radio, tracks, summary=summary, accept_removals=accept_removals
        )
        try:
            albums = read_band_albums(JsonStore(settings.albums_dir), band.slug)
        except UnreadableArtifactError:
            LOG.warning("band_albums_unreadable", extra={"band": band.slug}, exc_info=True)
            summary.unreadable.append(band.slug)
            continue
        _load_albums(conn, series_id, albums)
    conn.execute(DROP_UNPLAYED_LIVE_TRACKS)
    return summary


def link_band_artists(conn: Connection) -> None:
    """Run last, once artists are merged and named, since either can change their ids."""
    with conn.cursor() as cursor:
        cursor.executemany(
            LINK_ARTIST,
            [(name_key(name), series_id) for series_id, name, _ in conn.execute(LIVE_SERIES)],
        )


def _load_band(  # noqa: PLR0913 - the parts of one load, handed down
    conn: Connection,
    listing: Listing,
    radio: RadioSongs,
    tracks: TrackWriter,
    *,
    summary: LiveSummary,
    accept_removals: bool,
) -> int:
    """The band's series id."""
    band, concerts = listing.band, listing.concerts
    series_id = upsert(conn, SHOWS, _series_row(band, listing.name))
    _remove_gone(conn, band, series_id, concerts, summary, accept_removals=accept_removals)
    if not concerts:
        return series_id
    venue_ids = _places(conn, concerts)
    tour_ids = upsert_many(
        conn,
        TOURS,
        [{"series_id": series_id, "name": c.tour} for c in concerts if c.tour],
    )
    day_orders = _day_orders(concerts)
    event_ids = upsert_many(
        conn,
        LISTED_EPISODES,
        [
            _concert_row(
                c,
                listing,
                series_id,
                venue_ids=venue_ids,
                tour_ids=tour_ids,
                day_order=day_orders[c.id],
            )
            for c in concerts
        ],
    )
    ids = [event_ids[SOURCE, c.id] for c in concerts]
    conn.execute("delete from event_sets where event_id = any(%s)", (ids,))
    sets: list[tuple[object, ...]] = []
    songs: list[list[object]] = []
    pending: list[tuple[int, Track]] = []
    for concert, event_id in zip(concerts, ids, strict=True):
        position = 0
        for number, part in enumerate(concert.sets):
            sets.append((event_id, number, part.name, part.encore))
            for song in part.songs:
                credit = credit_of(song, listing.name, band)
                track_id = None
                if song.counted:
                    summary.played += 1
                    match = radio.match(credit.artist, credit.artist_mbid, credit.title)
                    if match.song:
                        track_id = match.song.track_id
                    else:
                        track = Track(
                            key=credit.track_key, title=credit.title, artist=credit.artist
                        )
                        pending.append((len(songs), track))
                songs.append(
                    [
                        event_id,
                        position,
                        number,
                        track_id,
                        song.title,
                        credit.artist,
                        song.tape,
                        song.guest,
                        song.note,
                    ]
                )
                position += 1
    for (index, _), track_id in zip(
        pending, tracks.ids_of([track for _, track in pending]), strict=True
    ):
        songs[index][3] = track_id
    with conn.cursor() as cursor:
        cursor.executemany(INSERT_SET, sets)
        cursor.executemany(INSERT_SONG, songs)
    summary.concerts += len(concerts)
    return series_id


def _load_albums(conn: Connection, series_id: int, saved: BandAlbums | None) -> None:
    """Replaces the band's albums with those saved; a band never fetched keeps none."""
    conn.execute("delete from albums where series_id = %s", (series_id,))
    if saved is None:
        return
    ids = upsert_many(
        conn,
        ALBUMS,
        [
            {
                "series_id": series_id,
                "source_id": album.id,
                "title": album.title,
                "released": album.released,
                "ord": position,
                "kind": album.kind,
            }
            for position, album in enumerate(saved.albums)
        ],
    )
    played: dict[str, set[int]] = defaultdict(set)
    for track_id, *titles in conn.execute(PLAYED_TITLES, (series_id,)):
        for key in {key for title in titles for key in played_keys(title)}:
            played[key].add(track_id)
    songs = [
        (ids[series_id, album.id], position, title)
        for album in saved.albums
        for position, title in enumerate(album.songs)
    ]
    with conn.cursor() as cursor:
        cursor.executemany(
            INSERT_ALBUM_SONG,
            [(*song, plain_title(song[2]) or None) for song in songs],
        )
        cursor.executemany(
            INSERT_ALBUM_SONG_TRACK,
            [
                (album_id, position, track_id)
                for album_id, position, title in songs
                for track_id in set().union(*(played[k] for k in album_song_keys(title)))
            ],
        )


def _series_row(band: Band, name: str) -> dict[str, object]:
    # A band's series is named by its id at the source, as a show is by its account there.
    return {
        "slug": band.slug,
        "name": name,
        "source": SOURCE,
        "account": band.mbid,
        "weekday": None,
        "description": None,
        "image_url": None,
        "kind": "live",
    }


def _remove_gone(  # noqa: PLR0913 - the parts of one load, handed down
    conn: Connection,
    band: Band,
    series_id: int,
    concerts: list[Concert],
    summary: LiveSummary,
    *,
    accept_removals: bool,
) -> None:
    listed = {concert.id for concert in concerts}
    loaded = conn.execute(
        "select id, external_id from events where series_id = %s and kind = 'concert'",
        (series_id,),
    ).fetchall()
    gone = [event_id for event_id, external_id in loaded if external_id not in listed]
    if not gone:
        return
    if not accept_removals and len(gone) > MAX_REMOVED_SHARE * len(loaded):
        summary.kept_removed[band.slug] = len(gone)
        return
    conn.execute("delete from events where id = any(%s)", (gone,))


def _places(conn: Connection, concerts: list[Concert]) -> dict[str, int]:
    """Each venue's id by its id at the source, its city written first."""
    cities: dict[str, dict[str, object]] = {}
    venues: dict[str, tuple[dict[str, object], str | None]] = {}
    for concert in concerts:
        venue = concert.venue
        if not (venue and venue.id):
            continue
        city = venue.city
        if city and city.id:
            cities[city.id] = {
                "name": city.name,
                "state": city.state,
                "country": city.country,
                "source": SOURCE,
                "external_id": city.id,
            }
        row: dict[str, object] = {"name": venue.name, "source": SOURCE, "external_id": venue.id}
        venues[venue.id] = (row, city.id if city and city.id else None)
    city_ids = upsert_many(conn, CITIES, list(cities.values()))
    rows = [
        {**row, "city_id": city_ids[SOURCE, city] if city else None}
        for row, city in venues.values()
    ]
    return {str(key): venue_id for (_, key), venue_id in upsert_many(conn, VENUES, rows).items()}


def _day_orders(concerts: list[Concert]) -> dict[str, int]:
    """Which of a band's concerts on one date each is, from 0. They are kept newest first, so
    on one date the last listed was played first."""
    seen: Counter[object] = Counter()
    orders: dict[str, int] = {}
    for concert in reversed(concerts):
        orders[concert.id] = seen[concert.date]
        seen[concert.date] += 1
    return orders


def _concert_row(  # noqa: PLR0913 - one row from the parts the load worked out
    concert: Concert,
    listing: Listing,
    series_id: int,
    *,
    venue_ids: dict[str, int],
    tour_ids: dict[tuple[object, ...], int],
    day_order: int,
) -> dict[str, object]:
    venue = concert.venue
    city = venue.city if venue else None
    where = [part for part in (venue.name if venue else "", city.name if city else "") if part]
    return {
        "series_id": series_id,
        "source": SOURCE,
        "external_id": concert.id,
        "url": None,
        "title": ", ".join(where) or listing.name,
        "aired_on": concert.date,
        "kind": "concert",
        "venue_id": venue_ids.get(venue.id) if venue and venue.id else None,
        "tour_id": tour_ids.get((series_id, concert.tour)) if concert.tour else None,
        "day_order": day_order,
        "note": concert.note,
    }
