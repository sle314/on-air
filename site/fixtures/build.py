"""Writes the site's sample data with the pipeline's own models, so it is always data the
pipeline could have produced. Run from site/: uv run --project ../pipeline python fixtures/build.py"""

import shutil
from datetime import UTC, date, datetime
from pathlib import Path

from on_air.domain.albums import Album, BandAlbums, albums_file
from on_air.domain.concerts import (
    BandConcerts,
    City,
    Concert,
    ConcertSet,
    ConcertSong,
    Venue,
    concerts_file,
)
from on_air.domain.models import Episode, Track, TrackPlay
from on_air.params import AnalysisParams
from on_air.runs import RunRecord
from on_air.storage import (
    ARTIST_NAMES,
    CAA_RELEASE_GROUPS,
    EPISODE,
    EPISODES,
    MB_AREAS,
    MB_ARTISTS,
    MB_RECORDING_RELEASES,
    MB_RECORDINGS,
    PLAYS,
    RUN,
    WIKIDATA_LOGOS,
    WIKIDATA_PORTRAITS,
    WIKIMEDIA_FILES,
    JsonStore,
    episode_dir,
)

DATA = Path(__file__).parent / "data"
SHOW = "sample-show"
COVER = "https://is1-ssl.mzstatic.com/image/thumb/sample/{}/400x400cc.jpg"


def episode(
    slug: str, aired: date | None, published: str, *, artwork: bool = True
) -> Episode:
    return Episode(
        source="mixcloud",
        external_id=f"/sample/{slug}/",
        url=f"https://www.mixcloud.com/sample/{slug}/",
        title=f"Sample Show - {slug}",
        published_at=datetime.fromisoformat(published).astimezone(UTC),
        duration_s=7200,
        aired_on=aired,
        image_url=f"https://thumbnailer.mixcloud.com/unsafe/600x600/sample/{slug}.jpg"
        if artwork
        else None,
    )


def track(
    key: str, artist: str, title: str, *, cover: bool = True, **details: str
) -> Track:
    return Track(
        key=f"shazam:{key}",
        artist=artist,
        title=title,
        cover_url=COVER.format(key) if cover else None,
        **details,
    )


QUEEN = {"apple_artist_id": "3296287", "genre": "Rock", "label": "EMI"}
SOMEBODY = track("q1", "Queen", "Somebody To Love", isrc="GBUM71405411", **QUEEN)
REMASTER = track(
    "q2", "Queen", "Somebody To Love (Remastered 2011)", isrc="GBUM71405411", **QUEEN
)
LIVE = track("q3", "Queen", "Somebody To Love (Live)", isrc="GBUM70000001", **QUEEN)
COVER_VERSION = track(
    "af", "Aretha Franklin", "Somebody To Love", apple_artist_id="197"
)
TEXAS_SUN = track(
    "kb",
    "Khruangbin & Leon Bridges",
    "Texas Sun",
    isrc="US38W1945606",
    apple_artist_id="1046467",
)
TEXAS_SUN_NAMED = track(
    "kn", "Khruangbin & Leon Bridges", "Texas Sun", isrc="US38W1945606"
)
RED_RIGHT_HAND = track(
    "nc",
    "Nick Cave & The Bad Seeds",
    "Red Right Hand",
    apple_artist_id="1225433",
    genre="Alternative",
    label="Mute",
)
CECA = track(
    "cc",
    "Цеца",
    "Кукавица",
    isrc="RSA010600001",
    apple_artist_id="40981218",
    album="Идентитет",
    released="2006",
)
# The same title recorded again under its own ISRC, aired only in the guest mix: the two
# count apart, each named by its album.
CECA_LIVE = track(
    "cl",
    "Цеца",
    "Кукавица",
    isrc="RSA011300001",
    apple_artist_id="40981218",
    album="Live",
    released="2013",
)
# Without a cover, and its artist without a photo, so pages fall back to placeholders.
BANGS = track(
    "bg",
    "!!!",
    "Me and Giuliani Down by the School Yard",
    cover=False,
    apple_artist_id="1112",
)
BALASEVIC = track(
    "db",
    "Đorđe Balašević",
    "Ne lomite mi bagrenje",
    isrc="YUA018500001",
    apple_artist_id="2104",
)

# Another band of the same name, told apart by MusicBrainz; aired only in the guest mix, so
# the show's stats don't change.
NAMESAKE = track(
    "qn", "Queen", "Crown Jewels", isrc="AUQ000000001", apple_artist_id="9000001"
)

ARTISTS = {
    "3296287": "Queen",
    "9000001": "Queen",
    "197": "Aretha Franklin",
    "1046467": "Khruangbin",
    "1225433": "Nick Cave & The Bad Seeds",
    "40981218": "Цеца",
    "1112": "!!!",
    "2104": "Đorđe Balašević",
}


def at(song: Track, start_s: float, end_s: float, hits: int = 3) -> TrackPlay:
    return TrackPlay(track=song, start_s=start_s, end_s=end_s, hits=hits)


COMPLETE_2025 = episode("07112025", date(2025, 11, 7), "2025-11-07T12:00:00Z")
SECOND_2025 = episode("05122025", date(2025, 12, 5), "2025-12-05T12:00:00Z")
INCOMPLETE = episode("09012026", date(2026, 1, 9), "2026-01-09T12:00:00Z")
LISTED_ONLY = episode("16012026", date(2026, 1, 16), "2026-01-16T12:00:00Z")
UNDATED = episode("special", None, "2026-02-06T23:30:00Z")
# Without artwork, so a show's picture falls back to an earlier episode's.
LATEST = episode("13022026", date(2026, 2, 13), "2026-02-13T12:00:00Z", artwork=False)
UNLISTED = episode("guest-mix", None, "2026-01-20T12:00:00Z")

# Each run's plays, and where the clips that couldn't be checked start.
RUNS: dict[Episode, tuple[list[TrackPlay], tuple[float, ...]]] = {
    # The two Queen copies back to back are one airing.
    COMPLETE_2025: (
        [at(SOMEBODY, 0, 120), at(REMASTER, 120, 252), at(RED_RIGHT_HAND, 600, 852)],
        (),
    ),
    SECOND_2025: (
        [
            at(TEXAS_SUN, 0, 192),
            at(RED_RIGHT_HAND, 900, 1092),
            at(TEXAS_SUN_NAMED, 1800, 1992),
            at(COVER_VERSION, 2400, 2592),
        ],
        (),
    ),
    INCOMPLETE: (
        [at(LIVE, 300, 492), at(CECA, 1200, 1392, hits=2)],
        (540.0, 1980.0, 2040.0),
    ),
    UNDATED: ([at(BANGS, 0, 312), at(BALASEVIC, 600, 792)], ()),
    LATEST: (
        [at(SOMEBODY, 60, 252), at(RED_RIGHT_HAND, 1200, 1392), at(CECA, 3000, 3192)],
        (),
    ),
    UNLISTED: (
        [at(COVER_VERSION, 0, 192), at(NAMESAKE, 600, 792), at(CECA_LIVE, 1200, 1392)],
        (300.0,),
    ),
}


def mb_recording(
    mbid: str, released: str, *artists: tuple[str, str], first_in: str | None = None
) -> dict:
    """first_in is the state its first release came out in."""
    credits = [
        {"name": name, "artist": {"id": artist, "name": name}}
        for artist, name in artists
    ]
    events = [{"date": released, "area": {"iso-3166-1-codes": [first_in]}}]
    releases = [{"date": released, "release-events": events}] if first_in else []
    return {
        "id": mbid,
        "first-release-date": released,
        "artist-credit": credits,
        "releases": releases,
    }


# What MusicBrainz would say: Balašević is filed under Yugoslavia and started in Novi Sad,
# which lies in Serbia, so his 1985 song is Serbia and Yugoslavia, where it first came out.
# Texas Sun, by two American artists, first came out in the UK.
MB_RECORDINGS_BY_ISRC = {
    "GBUM71405411": [
        mb_recording("mb-q1", "1976-11-12", ("mb-queen", "Queen"), first_in="GB")
    ],
    "US38W1945606": [
        mb_recording(
            "mb-kb",
            "2019-02-12",
            ("mb-kb", "Khruangbin"),
            ("mb-lb", "Leon Bridges"),
            first_in="GB",
        )
    ],
    "RSA010600001": [mb_recording("mb-cc", "2006", ("mb-ceca", "Ceca"))],
    "YUA018500001": [
        mb_recording("mb-db", "1985", ("mb-db", "Đorđe Balašević"), first_in="YU")
    ],
    "GBUM70000001": [],
    "RSA011300001": [],
    "AUQ000000001": [mb_recording("mb-qn", "2001", ("mb-queen-au", "Queen"))],
}
MB_ARTISTS_BY_ID = {
    "mb-queen": {"id": "mb-queen", "country": "GB"},
    "mb-queen-au": {"id": "mb-queen-au", "country": "AU"},
    "mb-kb": {"id": "mb-kb", "country": "US"},
    "mb-lb": {"id": "mb-lb", "country": "US"},
    "mb-ceca": {"id": "mb-ceca", "country": "RS"},
    "mb-db": {
        "id": "mb-db",
        "country": "YU",
        "begin-area": {"id": "novi-sad"},
        "relations": [
            {
                "type": "wikidata",
                "url": {"resource": "https://www.wikidata.org/wiki/Q-db"},
            }
        ],
    },
    # Looked up by the id its band file names, though no radio song credits it.
    "00000000-0000-4000-8000-000000000001": {
        "id": "00000000-0000-4000-8000-000000000001",
        "country": "HR",
        "relations": [
            {
                "type": "wikidata",
                "url": {"resource": "https://www.wikidata.org/wiki/Q-sb"},
            }
        ],
    },
}
# What MusicBrainz and the Cover Art Archive would say: Texas Sun came out as a single, a
# compilation's cover aside, and the single's cover is shown before its scan's.
RECORDING_RELEASES = {
    "mb-kb": [
        {
            "date": "2020-01-01",
            "release-group": {
                "id": "rg-hits",
                "primary-type": "Album",
                "secondary-types": ["Compilation"],
            },
        },
        {
            "date": "2019-12-10",
            "release-group": {
                "id": "rg-texas-sun",
                "primary-type": "Single",
                "secondary-types": [],
            },
        },
    ]
}
RELEASE_GROUP_COVERS = {
    "rg-texas-sun": {
        "images": [
            {
                "front": True,
                "image": "https://coverartarchive.org/release/sample/1.jpg",
                "thumbnails": {
                    "500": "https://coverartarchive.org/release/sample/1-500.jpg"
                },
            }
        ]
    }
}
# What Wikidata and Commons would say: Balašević and The Sample Band have photos, credited to
# their authors, and the band a logo too, which it is shown by.
PORTRAITS = {"Q-db": "Balasevic sample.jpg", "Q-sb": "Sample band.jpg"}
LOGOS = {"Q-db": None, "Q-sb": "Sample band logo.svg"}
COMMONS_FILES = {
    "Sample band logo.svg": {
        "title": "File:Sample band logo.svg",
        "imageinfo": [
            {
                "url": "https://upload.wikimedia.org/sample/sample-band-logo.svg",
                "thumburl": "https://upload.wikimedia.org/sample/400px-sample-band-logo.svg.png",
                "descriptionurl": "https://commons.wikimedia.org/wiki/File:Sample_band_logo.svg",
                "extmetadata": {
                    "Artist": {"value": "Sample Designer"},
                    "LicenseShortName": {"value": "Public domain"},
                },
            }
        ],
    },
    "Sample band.jpg": {
        "title": "File:Sample band.jpg",
        "imageinfo": [
            {
                "url": "https://upload.wikimedia.org/sample/sample-band.jpg",
                "thumburl": "https://upload.wikimedia.org/sample/400px-sample-band.jpg",
                "descriptionurl": "https://commons.wikimedia.org/wiki/File:Sample_band.jpg",
                "extmetadata": {
                    "Artist": {"value": "Sample Photographer"},
                    "LicenseShortName": {"value": "CC BY 4.0"},
                    "LicenseUrl": {
                        "value": "https://creativecommons.org/licenses/by/4.0"
                    },
                },
            }
        ],
    },
    "Balasevic sample.jpg": {
        "title": "File:Balasevic sample.jpg",
        "imageinfo": [
            {
                "url": "https://upload.wikimedia.org/sample/balasevic.jpg",
                "thumburl": "https://upload.wikimedia.org/sample/400px-balasevic.jpg",
                "descriptionurl": "https://commons.wikimedia.org/wiki/File:Balasevic_sample.jpg",
                "extmetadata": {
                    "Artist": {
                        "value": '<a href="//commons.wikimedia.org">Sample Author</a>'
                    },
                    "LicenseShortName": {"value": "CC BY-SA 3.0"},
                    "LicenseUrl": {
                        "value": "https://creativecommons.org/licenses/by-sa/3.0"
                    },
                },
            }
        ],
    },
}
MB_AREAS_BY_ID = {
    "novi-sad": {
        "id": "novi-sad",
        "type": "City",
        "relations": [
            {"type": "part of", "direction": "backward", "area": {"id": "serbia"}}
        ],
    },
    "serbia": {"id": "serbia", "type": "Country", "iso-3166-1-codes": ["RS"]},
}


SYNCED_AT = datetime(2025, 10, 2, tzinfo=UTC)
VENUE = Venue(
    id="sv1",
    name="Sample Hall",
    city=City(id="sc1", name="Sampletown", country="HR"),
)
# An earlier concert abroad, on another tour, so tours, places and debuts have more than one.
EARLY_VENUE = Venue(
    id="sv2",
    name="Old Club",
    city=City(id="sc2", name="Elsewhere", country="SI"),
)
# A band seen only live, playing the show's Queen song as a cover: the radio's pages and
# counts must stay as they are with it loaded.
SAMPLE_BAND = BandConcerts(
    band="The Sample Band",
    mbid="00000000-0000-4000-8000-000000000001",
    synced_at=SYNCED_AT,
    concerts=(
        Concert(
            id="sample-2",
            date=date(2025, 4, 12),
            venue=VENUE,
            tour="Sample Tour",
            sets=(
                ConcertSet(
                    songs=(
                        ConcertSong(title="Sample Intro", tape=True),
                        ConcertSong(title="Sample Original"),
                        ConcertSong(title="Somebody to Love", artist="Queen"),
                        ConcertSong(title=""),
                    )
                ),
                ConcertSet(encore=1, songs=(ConcertSong(title="Sample Closer"),)),
            ),
        ),
        Concert(id="sample-1", date=date(2025, 4, 11), venue=VENUE),
        Concert(
            id="sample-0",
            date=date(2024, 6, 1),
            venue=EARLY_VENUE,
            tour="Early Tour",
            sets=(
                ConcertSet(
                    songs=(
                        ConcertSong(title="Sample Original"),
                        ConcertSong(title="Sample Rarity"),
                    )
                ),
            ),
        ),
    ),
)
# A band the radio aired too, so its page has both concerts and shows.
NICK_CAVE = BandConcerts(
    band="Nick Cave & The Bad Seeds",
    mbid="00000000-0000-4000-8000-000000000002",
    synced_at=SYNCED_AT,
    concerts=(
        Concert(
            id="sample-nc-1",
            date=date(2025, 10, 1),
            venue=VENUE,
            sets=(
                ConcertSet(
                    songs=(
                        ConcertSong(title="Red Right Hand"),
                        ConcertSong(title="Sample Ballad"),
                    )
                ),
            ),
        ),
    ),
)
BANDS = {"the-sample-band": SAMPLE_BAND, "nick-cave-the-bad-seeds": NICK_CAVE}
# The Sample Band's albums: one with a song heard live under another spelling, a cover it
# plays live and one never played, and a later one none of whose songs were played.
SAMPLE_ALBUMS = BandAlbums(
    mbid=SAMPLE_BAND.mbid or "",
    synced_at=SYNCED_AT,
    albums=(
        Album(
            id="sample-album-1",
            title="Sample Debut",
            released="2019-03-01",
            songs=(
                "Sample Original - Remastered",
                "Sample Rarity",
                "Somebody to Love",
                "Sample Deep Cut",
            ),
        ),
        Album(
            id="sample-album-2",
            title="Sample Return",
            released="2023",
            songs=("Sample New",),
        ),
    ),
)


def main() -> None:
    shutil.rmtree(DATA, ignore_errors=True)
    listed = [COMPLETE_2025, SECOND_2025, INCOMPLETE, LISTED_ONLY, UNDATED, LATEST]
    JsonStore(DATA / "shows" / SHOW).write(EPISODES, listed)
    catalog = JsonStore(DATA / "catalog")
    catalog.write(ARTIST_NAMES, ARTISTS)
    catalog.write(MB_RECORDINGS, MB_RECORDINGS_BY_ISRC)
    catalog.write(MB_ARTISTS, MB_ARTISTS_BY_ID)
    catalog.write(MB_AREAS, MB_AREAS_BY_ID)
    catalog.write(MB_RECORDING_RELEASES, RECORDING_RELEASES)
    catalog.write(CAA_RELEASE_GROUPS, RELEASE_GROUP_COVERS)
    catalog.write(WIKIDATA_PORTRAITS, PORTRAITS)
    catalog.write(WIKIDATA_LOGOS, LOGOS)
    catalog.write(WIKIMEDIA_FILES, COMMONS_FILES)
    for slug, band in BANDS.items():
        JsonStore(DATA / "concerts").write(concerts_file(slug), band)
    JsonStore(DATA / "albums").write(albums_file("the-sample-band"), SAMPLE_ALBUMS)
    for found, (plays, failed_at) in RUNS.items():
        store = JsonStore(episode_dir(DATA / "runs", found))
        store.write(EPISODE, found)
        store.write(PLAYS, plays)
        record = RunRecord(
            params=AnalysisParams(),
            clips=120,
            failed=len(failed_at),
            failed_at=failed_at,
        )
        store.write(RUN, record)


if __name__ == "__main__":
    main()
