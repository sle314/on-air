"""Writes the site's sample data with the pipeline's own models, so it is always data the
pipeline could have produced. Run from site/: uv run --project ../pipeline python fixtures/build.py"""

import shutil
from datetime import UTC, date, datetime
from pathlib import Path

from on_air.domain.models import Episode, Track, TrackPlay
from on_air.params import AnalysisParams
from on_air.runs import RunRecord
from on_air.setlists.fetch import SETLISTS, SetlistFile
from on_air.storage import (
    ARTIST_NAMES,
    EPISODE,
    EPISODES,
    MB_AREAS,
    MB_ARTISTS,
    MB_RECORDINGS,
    PLAYS,
    RUN,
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
}
# What Wikidata and Commons would say: Balašević has a photo, credited to its author.
PORTRAITS = {"Q-db": "Balasevic sample.jpg"}
COMMONS_FILES = {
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
    }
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


BAND = "the-sample-band"
BAND_MBID = "00000000-0000-4000-8000-000000000001"
BAND_ARTIST = {"mbid": BAND_MBID, "name": "The Sample Band"}
VENUE = {
    "id": "sv1",
    "name": "Sample Hall",
    "city": {
        "id": "sc1",
        "name": "Sampletown",
        "country": {"code": "HR", "name": "Croatia"},
    },
}
# A band seen only live, playing the show's Queen song as a cover: the radio's pages and
# counts must stay as they are with it loaded.
CONCERTS: tuple[dict[str, object], ...] = (
    {
        "id": "sample-2",
        "eventDate": "12-04-2025",
        "artist": BAND_ARTIST,
        "venue": VENUE,
        "tour": {"name": "Sample Tour"},
        "sets": {
            "set": [
                {
                    "song": [
                        {"name": "Sample Intro", "tape": True},
                        {"name": "Sample Original"},
                        {"name": "Somebody to Love", "cover": {"name": "Queen"}},
                        {"name": ""},
                    ]
                },
                {"encore": 1, "song": [{"name": "Sample Closer"}]},
            ]
        },
        "url": "https://example.test/setlists/sample-2",
    },
    {
        "id": "sample-1",
        "eventDate": "11-04-2025",
        "artist": BAND_ARTIST,
        "venue": VENUE,
        "sets": {"set": []},
        "url": "https://example.test/setlists/sample-1",
    },
)


# A band the radio aired too, so its page has both concerts and shows.
NICK_CAVE = "nick-cave-the-bad-seeds"
NICK_CAVE_MBID = "00000000-0000-4000-8000-000000000002"
NICK_CAVE_CONCERTS: tuple[dict[str, object], ...] = (
    {
        "id": "sample-nc-1",
        "eventDate": "01-10-2025",
        "artist": {"mbid": NICK_CAVE_MBID, "name": "Nick Cave & The Bad Seeds"},
        "venue": VENUE,
        "sets": {"set": [{"song": [{"name": "Red Right Hand"}, {"name": "Sample Ballad"}]}]},
        "url": "https://example.test/setlists/sample-nc-1",
    },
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
    catalog.write(WIKIDATA_PORTRAITS, PORTRAITS)
    catalog.write(WIKIMEDIA_FILES, COMMONS_FILES)
    for slug, mbid, concerts in (
        (BAND, BAND_MBID, CONCERTS),
        (NICK_CAVE, NICK_CAVE_MBID, NICK_CAVE_CONCERTS),
    ):
        JsonStore(DATA / "setlists" / slug).write(
            SETLISTS,
            SetlistFile(
                fetched_at=datetime(2025, 10, 2, tzinfo=UTC),
                mbid=mbid,
                setlists=concerts,
            ),
        )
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
