from pathlib import Path

import httpx
import pytest
from pydantic import JsonValue

from audio_scraper.answers import Record
from audio_scraper.catalog.facts import ArtistFacts, SongFacts
from audio_scraper.catalog.musicbrainz import Area, MusicBrainzData, Recording
from audio_scraper.domain.models import Track
from audio_scraper.domain.text import name_key
from audio_scraper.services.musicbrainz import MusicBrainzFacts, read_musicbrainz
from audio_scraper.storage import MB_AREAS, MB_ARTISTS, MB_RECORDINGS, JsonStore
from tests.factories import EKV, ISRC, musicbrainz_found, musicbrainz_recording

GONE = "gone-id"


def area(area_id: str, kind: str, codes: list[str], parent: str | None = None) -> Record:
    relations: list[JsonValue] = (
        [{"type": "part of", "direction": "backward", "area": {"id": parent}}] if parent else []
    )
    return {"id": area_id, "type": kind, "iso-3166-1-codes": list(codes), "relations": relations}


class FakeMusicBrainz:
    def __init__(self, failing: set[str] | None = None) -> None:
        self.asked: list[str] = []
        self.failing = failing or set()
        self.recordings_by_isrc = {
            ISRC: [musicbrainz_recording("rec-1", (EKV, "Ekatarina Velika"))]
        }
        self.artists_by_id: dict[str, Record] = {
            # Filed under Yugoslavia, started in Belgrade.
            EKV: {
                "id": EKV,
                "country": "YU",
                "begin-area": {"id": "belgrade"},
                "relations": [
                    {"type": "wikidata", "url": {"resource": "https://www.wikidata.org/wiki/Q1"}}
                ],
            },
        }
        self.areas_by_id = {
            "belgrade": area("belgrade", "City", [], parent="serbia"),
            "serbia": area("serbia", "Country", ["RS"]),
        }
        self.found_by_search: dict[str, list[Record]] = {}
        self.found_by_name: dict[str, list[Record]] = {}

    def _ask(self, key: str) -> None:
        self.asked.append(key)
        if key in self.failing:
            raise httpx.ConnectError(key)

    async def recordings(self, isrc: str) -> list[Record]:
        self._ask(isrc)
        return self.recordings_by_isrc.get(isrc, [])

    async def artist(self, mbid: str) -> Record | None:
        self._ask(mbid)
        return self.artists_by_id.get(mbid)

    async def area(self, area_id: str) -> Record | None:
        self._ask(area_id)
        return self.areas_by_id.get(area_id)

    async def find_artist(self, name: str) -> list[Record]:
        self._ask(f"name:{name}")
        return self.found_by_name.get(name, [])

    async def search(self, track: Track) -> list[Record]:
        self._ask(f"search:{track.title}")
        return self.found_by_search.get(track.title, [])


def song(isrc: str | None) -> Track:
    return Track(key=f"k{isrc}", artist="EKV", title="Song", isrc=isrc)


EKV_FACTS = SongFacts(
    ids={"musicbrainz": "rec-1"},
    first_released="1986",
    artists=(
        ArtistFacts(
            name="Ekatarina Velika", ids={"musicbrainz": EKV, "wikidata": "Q1"}, country="RS"
        ),
    ),
)


async def test_finds_a_state_today_through_where_an_artist_started(tmp_path) -> None:
    store = JsonStore(tmp_path)
    lookups = FakeMusicBrainz()
    found = await MusicBrainzFacts(store, lookups).song_facts([song(ISRC), song(None)])
    assert lookups.asked == [ISRC, "search:Song", EKV, "belgrade", "serbia"]
    assert found == {f"k{ISRC}": EKV_FACTS}
    again = FakeMusicBrainz()
    assert await MusicBrainzFacts(store, again).song_facts([song(ISRC)]) == found
    assert again.asked == []
    assert await MusicBrainzFacts(store, None).song_facts([song(ISRC)]) == found


async def test_remembers_what_musicbrainz_doesnt_know(tmp_path) -> None:
    store = JsonStore(tmp_path)
    unknown = [song("GBAAA0000001")]
    await MusicBrainzFacts(store, FakeMusicBrainz()).song_facts(unknown)
    lookups = FakeMusicBrainz()
    assert await MusicBrainzFacts(store, lookups).song_facts(unknown) == {}
    assert lookups.asked == []


async def test_a_failed_lookup_is_asked_again_next_time(tmp_path) -> None:
    store = JsonStore(tmp_path)
    failing = FakeMusicBrainz(failing={EKV})
    skipping = MusicBrainzFacts(store, failing)
    found = await skipping.song_facts([song(ISRC)])
    assert found[f"k{ISRC}"].artists[0].country is None
    assert skipping.skipped == 1
    lookups = FakeMusicBrainz()
    complete = MusicBrainzFacts(store, lookups)
    found = await complete.song_facts([song(ISRC)])
    assert complete.skipped == 0
    assert lookups.asked == [EKV, "belgrade", "serbia"]
    assert found == {f"k{ISRC}": EKV_FACTS}


async def test_artists_saved_before_links_were_asked_for_are_asked_again(tmp_path) -> None:
    store = JsonStore(tmp_path)
    old = FakeMusicBrainz()
    old.artists_by_id[EKV] = {"id": EKV, "country": "RS"}
    await MusicBrainzFacts(store, old).song_facts([song(ISRC)])
    lookups = FakeMusicBrainz()
    found = await MusicBrainzFacts(store, lookups).song_facts([song(ISRC)])
    assert EKV in lookups.asked
    assert found[f"k{ISRC}"].artists[0].ids["wikidata"] == "Q1"
    assert read_musicbrainz(store).artists[EKV] == lookups.artists_by_id[EKV]


async def test_a_song_unknown_by_isrc_is_found_by_exactly_its_artist_and_title(tmp_path) -> None:
    lookups = FakeMusicBrainz()
    title = "Zemlja (Remastered 2022)"
    lookups.found_by_search[title] = [
        musicbrainz_recording("cover", ("x", "Someone Else"), released="1990", title="Zemlja"),
        musicbrainz_recording(
            "other", (EKV, "Ekatarina Velika"), released="1985", title="Zemlja Snova"
        ),
        musicbrainz_recording(
            "reissue", (EKV, "Ekatarina Velika"), released="2022", title="Zemlja"
        ),
        musicbrainz_recording(
            "first", (EKV, "Ekatarina Velika"), released="1987-05", title="Zemlja"
        ),
    ]
    reissue = Track(key="z", artist="Ekatarina Velika", title=title, isrc="RSA042200425")
    found = await MusicBrainzFacts(JsonStore(tmp_path), lookups).song_facts([reissue])
    assert lookups.asked == ["RSA042200425", f"search:{title}", EKV, "belgrade", "serbia"]
    assert found["z"].ids == {"musicbrainz": "first"}
    assert found["z"].first_released == "1987-05"
    assert found["z"].artists[0].country == "RS"
    again = FakeMusicBrainz()
    await MusicBrainzFacts(JsonStore(tmp_path), again).song_facts([reissue])
    assert again.asked == []


@pytest.mark.parametrize(
    ("name", "found", "taken"),
    [
        (
            "Bob Marley",
            [
                musicbrainz_found("reggae", "Bob Marley", 100),
                musicbrainz_found("comedian", "Bob Marley", 87),
            ],
            "reggae",
        ),
        (
            "Bob Marley",
            [
                musicbrainz_found("band", "Bob Marley & The Wailers", 100),
                musicbrainz_found("solo", "Bob Marley", 80),
            ],
            "solo",
        ),
        (
            "PIPS",
            [musicbrainz_found("one", "Pips", 83), musicbrainz_found("two", "Pips", 83)],
            None,
        ),
        (
            "PIPS",
            [musicbrainz_found("one", "Pips", 93), musicbrainz_found("two", "Pips", 83)],
            "one",
        ),
        (
            "PIPS",
            [musicbrainz_found("one", "Pips", 92), musicbrainz_found("two", "Pips", 83)],
            None,
        ),
        ("Bob Marley", [musicbrainz_found("tribute", "Not Bob Marley", 100)], None),
        ("Bob Marley", [], None),
    ],
)
def test_an_artist_is_taken_by_name_only_when_it_surely_is_that_one(
    name: str, found: list[Record], taken: str | None
) -> None:
    data = MusicBrainzData(artist_searches={name_key(name): found})
    assert data.artist_named(name) == taken


async def test_artists_no_song_ties_are_found_by_name_with_when_their_band_formed(tmp_path) -> None:
    lookups = FakeMusicBrainz()
    lookups.found_by_name["Azra"] = [musicbrainz_found("azra", "Azra", 100)]
    lookups.artists_by_id["azra"] = {
        "id": "azra",
        "type": "Group",
        "country": "HR",
        "life-span": {"begin": "1977"},
        "relations": [],
    }
    lookups.found_by_name["Arsen"] = [musicbrainz_found("arsen", "Arsen", 100)]
    lookups.artists_by_id["arsen"] = {
        "id": "arsen",
        "type": "Person",
        "country": "HR",
        "life-span": {"begin": "1938-07-28"},
        "relations": [],
    }
    store = JsonStore(tmp_path)
    found = await MusicBrainzFacts(store, lookups).artist_facts(["Azra", "Arsen", "Nobody"])
    assert found == {
        "azra": ArtistFacts(name="Azra", ids={"musicbrainz": "azra"}, country="HR", began="1977"),
        # A person's start date is a birth date, so it doesn't count.
        "arsen": ArtistFacts(name="Arsen", ids={"musicbrainz": "arsen"}, country="HR"),
    }
    assert lookups.asked == ["name:Arsen", "name:Azra", "name:Nobody", "arsen", "azra"]
    again = FakeMusicBrainz()
    assert await MusicBrainzFacts(store, again).artist_facts(["Azra", "Arsen", "Nobody"]) == found
    assert again.asked == []


@pytest.mark.parametrize(
    ("artist", "state"),
    [
        ({"id": GONE, "country": "GB"}, "GB"),
        ({"id": GONE, "country": "YU"}, None),
        ({"id": GONE}, None),
    ],
)
def test_an_artist_state_is_its_country_unless_that_state_is_gone(
    artist: Record, state: str | None
) -> None:
    assert MusicBrainzData(artists={GONE: artist}).state(GONE) == state


def test_an_isrc_given_to_several_recordings_takes_the_earliest() -> None:
    data = MusicBrainzData(
        recordings={
            ISRC: [
                musicbrainz_recording("late", released="2006"),
                musicbrainz_recording("first", released="1986"),
            ]
        }
    )
    earliest = data.recording(song(ISRC))
    assert earliest is not None
    assert earliest.id == "first"


@pytest.mark.parametrize("pseudo", ["XE", "XW"])
def test_europe_and_the_world_are_not_an_artists_state(pseudo: str) -> None:
    data = MusicBrainzData(
        artists={
            "filed": {"id": "filed", "country": pseudo, "area": {"id": "region"}},
            "started": {"id": "started", "country": pseudo, "begin-area": {"id": "serbia"}},
        },
        areas={
            "region": area("region", "Country", [pseudo]),
            "serbia": area("serbia", "Country", ["RS"]),
        },
    )
    assert data.state("filed") is None
    assert data.areas_to_ask("filed") == []
    assert data.state("started") == "RS"


def test_an_area_climbs_to_what_contains_it_today_over_what_once_did() -> None:
    town: Record = {
        "id": "town",
        "type": "City",
        "relations": [
            {"type": "part of", "direction": "backward", "ended": True, "area": {"id": "yu"}},
            {"type": "part of", "direction": "backward", "ended": False, "area": {"id": "rs"}},
        ],
    }
    data = MusicBrainzData(
        artists={"band": {"id": "band", "country": "YU", "begin-area": {"id": "town"}}},
        areas={
            "town": town,
            "rs": area("rs", "Country", ["RS"]),
            "yu": area("yu", "Country", ["YU"]),
        },
    )
    assert data.state("band") == "RS"


async def test_an_isrc_is_asked_in_its_plain_form_and_a_broken_one_is_searched(tmp_path) -> None:
    lookups = FakeMusicBrainz()
    lowercase = Track(key="low", artist="EKV", title="Song", isrc=" yua-01-86-00001 ")
    broken = Track(key="broken", artist="EKV", title="Other", isrc="not-an-isrc")
    found = await MusicBrainzFacts(JsonStore(tmp_path), lookups).song_facts([lowercase, broken])
    assert lookups.asked[:2] == [ISRC, "search:Other"]
    assert found["low"] == EKV_FACTS


async def test_a_failed_area_stops_the_climb_until_the_next_load(tmp_path) -> None:
    store = JsonStore(tmp_path)
    failing = FakeMusicBrainz(failing={"belgrade"})
    skipping = MusicBrainzFacts(store, failing)
    found = await skipping.song_facts([song(ISRC)])
    assert (failing.asked, skipping.skipped) == ([ISRC, EKV, "belgrade"], 1)
    assert found[f"k{ISRC}"].artists[0].country is None
    assert await MusicBrainzFacts(store, FakeMusicBrainz()).song_facts([song(ISRC)]) == {
        f"k{ISRC}": EKV_FACTS
    }


def test_an_isrc_takes_a_dated_recording_over_an_undated_one() -> None:
    undated = musicbrainz_recording("undated")
    undated.pop("first-release-date")
    data = MusicBrainzData(
        recordings={ISRC: [undated, musicbrainz_recording("dated", released="2006")]}
    )
    found = data.recording(song(ISRC))
    assert found is not None
    assert found.id == "dated"


JOINT = Recording.model_validate(
    {
        "id": "r",
        "title": "Song",
        "artist-credit": [
            {"name": "Mac Miller", "joinphrase": " & ", "artist": {"id": "m", "name": "x"}},
            {"name": "Empire of the Sun", "artist": {"id": "e", "name": "y"}},
        ],
    }
)


@pytest.mark.parametrize("artist", ["Mac Miller & Empire of the Sun", "Empire of the Sun"])
def test_a_song_credited_jointly_is_found_under_the_whole_credit_or_one_artist(
    artist: str,
) -> None:
    assert JOINT.is_song(Track(key="k", artist=artist, title="Song (Live)"))


def test_a_jointly_credited_song_is_not_found_under_the_names_joined_otherwise() -> None:
    assert not JOINT.is_song(
        Track(key="k", artist="Mac Miller and Empire of the Sun", title="Song")
    )


def test_an_area_with_only_an_ended_link_climbs_to_what_once_contained_it() -> None:
    town: Record = {
        "id": "town",
        "type": "City",
        "relations": [
            {"type": "part of", "direction": "backward", "ended": True, "area": {"id": "yu"}},
            {"type": "part of", "direction": "forward", "area": {"id": "suburb"}},
        ],
    }
    assert Area.model_validate(town).parent == "yu"


async def test_a_damaged_file_costs_only_its_own_answers(tmp_path) -> None:
    store = JsonStore(tmp_path)
    await MusicBrainzFacts(store, FakeMusicBrainz()).song_facts([song(ISRC)])
    (tmp_path / MB_AREAS.filename).write_text("{")
    artists = (tmp_path / MB_ARTISTS.filename).read_bytes()
    data = read_musicbrainz(store)
    assert ISRC in data.recordings
    assert EKV in data.artists
    assert data.areas == {}
    lookups = FakeMusicBrainz()
    found = await MusicBrainzFacts(store, lookups).song_facts([song(ISRC)])
    assert lookups.asked == ["belgrade", "serbia"]
    assert found == {f"k{ISRC}": EKV_FACTS}
    assert (tmp_path / MB_ARTISTS.filename).read_bytes() == artists
    assert [p.read_text() for p in tmp_path.glob("musicbrainz/areas.json.*.damaged")] == ["{"]


class CountingStore(JsonStore):
    def __init__(self, root: Path) -> None:
        super().__init__(root)
        self.writes: list[str] = []

    def write_bytes(self, filename: str, data: bytes) -> Path:
        self.writes.append(filename)
        return super().write_bytes(filename, data)


async def test_answers_are_saved_together_not_one_write_each(tmp_path) -> None:
    store = CountingStore(tmp_path)
    isrcs = [f"GBAAA000000{n}" for n in range(5)]
    await MusicBrainzFacts(store, FakeMusicBrainz()).song_facts(map(song, isrcs))
    assert store.writes.count(MB_RECORDINGS.filename) == 1
    assert read_musicbrainz(store).recordings.keys() == set(isrcs)


class Interrupted(FakeMusicBrainz):
    async def recordings(self, isrc: str) -> list[Record]:
        if len(self.asked) == 2:
            raise KeyboardInterrupt
        return await super().recordings(isrc)


async def test_an_interrupted_run_keeps_what_it_was_told(tmp_path) -> None:
    store = JsonStore(tmp_path)
    isrcs = [f"GBAAA000000{n}" for n in range(5)]
    with pytest.raises(KeyboardInterrupt):
        await MusicBrainzFacts(store, Interrupted()).song_facts(map(song, isrcs))
    assert read_musicbrainz(store).recordings.keys() == set(isrcs[:2])


async def test_a_failed_search_by_name_counts_as_skipped(tmp_path) -> None:
    facts = MusicBrainzFacts(JsonStore(tmp_path), FakeMusicBrainz(failing={"name:Azra"}))
    assert await facts.artist_facts(["Azra"]) == {}
    assert facts.skipped == 1
