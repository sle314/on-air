from pathlib import Path

import httpx
import pytest
from pydantic import JsonValue

from on_air.answers import Record
from on_air.catalog.facts import ArtistFacts, SongFacts
from on_air.catalog.musicbrainz import (
    SEARCH_LIMIT,
    SEARCHED_FOR,
    Area,
    MusicBrainzData,
    Recording,
    search_key,
)
from on_air.domain.models import Track
from on_air.domain.text import name_key
from on_air.services.musicbrainz import MAX_FAILURES_IN_A_ROW, MusicBrainzFacts, read_musicbrainz
from on_air.storage import MB_AREAS, MB_ARTISTS, MB_RECORDINGS, JsonStore
from tests.factories import (
    EKV,
    ISRC,
    musicbrainz_found,
    musicbrainz_recording,
    musicbrainz_release,
)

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


@pytest.mark.parametrize(
    ("failing", "asked", "asked_again"),
    [
        (EKV, [ISRC, EKV], [EKV, "belgrade", "serbia"]),
        ("belgrade", [ISRC, EKV, "belgrade"], ["belgrade", "serbia"]),
    ],
    ids=["artist", "area"],
)
async def test_a_failed_lookup_stops_there_and_is_asked_again_next_time(
    tmp_path, failing: str, asked: list[str], asked_again: list[str]
) -> None:
    store = JsonStore(tmp_path)
    broken = FakeMusicBrainz(failing={failing})
    skipping = MusicBrainzFacts(store, broken)
    found = await skipping.song_facts([song(ISRC)])
    assert (broken.asked, skipping.complete) == (asked, False)
    assert found[f"k{ISRC}"].artists[0].country is None
    lookups = FakeMusicBrainz()
    complete = MusicBrainzFacts(store, lookups)
    found = await complete.song_facts([song(ISRC)])
    assert (lookups.asked, complete.complete) == (asked_again, True)
    assert found == {f"k{ISRC}": EKV_FACTS}


async def test_lookups_failing_in_a_row_leave_the_rest_for_the_next_load(tmp_path) -> None:
    isrcs = [f"GBAAA000000{n}" for n in range(6)]
    down = FakeMusicBrainz(failing=set(isrcs))
    facts = MusicBrainzFacts(JsonStore(tmp_path), down)
    await facts.song_facts([song(isrc) for isrc in isrcs])
    assert down.asked[:MAX_FAILURES_IN_A_ROW] == isrcs[:MAX_FAILURES_IN_A_ROW]
    assert not set(isrcs[MAX_FAILURES_IN_A_ROW:]) & set(down.asked)
    assert not facts.complete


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


async def test_an_artist_credited_on_a_song_found_by_isrc_needs_no_search(tmp_path) -> None:
    lookups = FakeMusicBrainz()
    store = JsonStore(tmp_path)
    await MusicBrainzFacts(store, lookups).song_facts([song(ISRC)])
    lookups.asked.clear()
    found = await MusicBrainzFacts(store, lookups).artist_facts(["EKATARINA VELIKA", "Azra"])
    assert found == {
        "ekatarina velika": EKV_FACTS.artists[0].model_copy(update={"name": "EKATARINA VELIKA"})
    }
    assert lookups.asked == ["name:Azra"]


async def test_an_artist_picked_by_hand_wins_over_any_search(tmp_path) -> None:
    lookups = FakeMusicBrainz()
    lookups.artists_by_id["azra"] = {"id": "azra", "country": "HR", "relations": []}
    store = JsonStore(tmp_path)
    picked = MusicBrainzFacts(store, lookups, chosen={"azra": "azra"})
    found = await picked.artist_facts(["AZRA"])
    assert found == {"azra": ArtistFacts(name="AZRA", ids={"musicbrainz": "azra"}, country="HR")}
    assert lookups.asked == ["azra"]


def recordings_crediting(*artists: tuple[str, str]) -> dict[str, list[Record]]:
    return {
        f"GBAAA000000{n}": [musicbrainz_recording(f"rec-{n}", artist)]
        for n, artist in enumerate(artists)
    }


def test_a_name_credited_to_two_artists_is_taken_for_neither_nor_searched() -> None:
    data = MusicBrainzData(
        recordings=recordings_crediting(("one", "Pips"), ("two", "Pips")),
        artist_searches={"pips": [musicbrainz_found("one", "Pips", 100)]},
    )
    assert data.artist_ids("Pips") == ()
    assert data.artist_facts("Pips") is None
    assert not data.needs_name_search("Pips")


def test_only_the_recording_a_song_takes_from_its_isrc_credits_artists_by_name() -> None:
    namesake = musicbrainz_recording("later", ("us", "Nirvana"), released="1991")
    ours = musicbrainz_recording("first", ("uk", "Nirvana UK"), released="1968")
    data = MusicBrainzData(recordings={"ISRC1": [namesake, ours]})
    assert data.credited_as("Nirvana UK") == {("uk",)}
    assert data.credited_as("Nirvana") == set()
    assert data.needs_name_search("Nirvana")


def test_a_name_found_by_search_is_matched_across_spellings() -> None:
    data = MusicBrainzData(
        artist_searches={
            "the brothers and sisters": [musicbrainz_found("bs", "The Brothers & Sisters", 100)]
        }
    )
    assert data.artist_named("The Brothers and Sisters") == "bs"


def joint(*artists: tuple[str, str, str | None]) -> MusicBrainzData:
    credit: list[JsonValue] = [
        {"name": name, "joinphrase": " & ", "artist": {"id": mbid, "name": name}}
        for mbid, name, _ in artists
    ]
    return MusicBrainzData(
        recordings={ISRC: [{"id": "rec", "title": "Song", "artist-credit": credit}]},
        artists={mbid: {"id": mbid, "country": state} for mbid, _, state in artists},
    )


@pytest.mark.parametrize(("crazy_horse", "state"), [("CA", "CA"), ("US", None), (None, None)])
def test_a_credit_line_of_several_artists_takes_only_a_state_they_all_share(
    crazy_horse: str | None, state: str | None
) -> None:
    data = joint(("ny", "Neil Young", "CA"), ("ch", "Crazy Horse", crazy_horse))
    assert data.artist_ids("Neil Young & Crazy Horse") == ("ny", "ch")
    assert data.artist_facts("Neil Young and Crazy Horse") == ArtistFacts(
        name="Neil Young and Crazy Horse", country=state
    )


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


def test_an_isrc_given_to_several_recordings_takes_the_earliest_dated_one() -> None:
    undated = musicbrainz_recording("undated")
    undated.pop("first-release-date")
    late, first = (
        musicbrainz_recording(m, released=y) for m, y in [("late", "2006"), ("first", "1986")]
    )
    earliest = MusicBrainzData(recordings={ISRC: [undated, late, first]}).recording(song(ISRC))
    assert earliest is not None
    assert earliest.id == "first"


def test_a_song_came_out_on_the_earliest_day_of_its_year_any_recording_did() -> None:
    single = musicbrainz_recording(
        "single", released="1991-03-01", releases=[musicbrainz_release("1991-03-01", "YU")]
    )
    album = musicbrainz_recording(
        "album", released="1991-09-01", releases=[musicbrainz_release("1991-09-01", "HR")] * 30
    )
    year_only = musicbrainz_recording("year-only", released="1991")
    data = MusicBrainzData(recordings={ISRC: [album, year_only, single]})
    facts = data.song_facts(song(ISRC))
    assert facts is not None
    assert facts.ids == {"musicbrainz": "album"}
    assert (facts.first_released, facts.first_released_in) == ("1991-03-01", "YU")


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


ONCE_IN_YU: JsonValue = {
    "type": "part of",
    "direction": "backward",
    "ended": True,
    "area": {"id": "yu"},
}


@pytest.mark.parametrize(
    ("other", "parent"),
    [
        ({"type": "part of", "direction": "backward", "ended": False, "area": {"id": "rs"}}, "rs"),
        ({"type": "part of", "direction": "forward", "area": {"id": "suburb"}}, "yu"),
    ],
    ids=["today-over-once", "only-once"],
)
def test_an_area_climbs_to_what_contains_it_today_else_what_once_did(
    other: JsonValue, parent: str
) -> None:
    town: Record = {"id": "town", "type": "City", "relations": [ONCE_IN_YU, other]}
    assert Area.model_validate(town).parent == parent


async def test_an_isrc_is_asked_in_its_plain_form_and_a_broken_one_is_searched(tmp_path) -> None:
    lookups = FakeMusicBrainz()
    lowercase = Track(key="low", artist="EKV", title="Song", isrc=" yua-01-86-00001 ")
    broken = Track(key="broken", artist="EKV", title="Other", isrc="not-an-isrc")
    found = await MusicBrainzFacts(JsonStore(tmp_path), lookups).song_facts([lowercase, broken])
    assert lookups.asked[:2] == [ISRC, "search:Other"]
    assert found["low"] == EKV_FACTS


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


@pytest.mark.parametrize(
    ("artist", "found"),
    [
        ("Mac Miller & Empire of the Sun", True),
        ("Empire of the Sun", True),
        ("Mac Miller and Empire of the Sun", False),
    ],
)
def test_a_song_credited_jointly_is_found_under_the_whole_credit_or_one_artist(
    artist: str, *, found: bool
) -> None:
    assert JOINT.is_song(Track(key="k", artist=artist, title="Song (Live)")) is found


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


async def test_a_failed_search_by_name_leaves_the_facts_incomplete(tmp_path) -> None:
    facts = MusicBrainzFacts(JsonStore(tmp_path), FakeMusicBrainz(failing={"name:Azra"}))
    assert await facts.artist_facts(["Azra"]) == {}
    assert not facts.complete


@pytest.mark.parametrize(
    ("releases", "place"),
    [
        ([musicbrainz_release("1990", "DE"), musicbrainz_release("1986", "YU")], "YU"),
        ([musicbrainz_release("1986", "GB", "GB")], "GB"),
        ([musicbrainz_release("1986", "GB", "US")], None),
        ([musicbrainz_release("1986", "XW")], None),
        ([musicbrainz_release("1986", "SU")], None),
        ([musicbrainz_release("1986")], None),
        ([musicbrainz_release("1990", "DE")], None),
        ([{"date": "1986", "country": "RS"}], "RS"),
        ([], None),
        ([musicbrainz_release("1986", "GB"), musicbrainz_release("1986-02-01", "US")], None),
        ([musicbrainz_release("1986-03-01", "GB"), musicbrainz_release("1987", "US")], "GB"),
    ],
    ids=[
        "earliest",
        "one-place",
        "several-places",
        "worldwide",
        "gone-unnamed",
        "no-place",
        "first-missing",
        "no-events",
        "no-releases",
        "a-year-and-a-day-in-it",
        "a-day-in-the-year",
    ],
)
def test_a_recording_is_first_released_where_only_its_earliest_releases_came_out(
    releases: list[JsonValue], place: str | None
) -> None:
    raw = musicbrainz_recording("r", released="1986", releases=releases)
    assert Recording.model_validate(raw).first_released_in == place


@pytest.mark.parametrize(
    ("saved", "asked"),
    [(None, True), (24, False), (25, True), (0, False)],
    ids=["never", "everything-found", "cut-short", "nothing-found"],
)
def test_a_search_is_asked_again_only_when_it_found_as_many_as_it_once_asked_for(
    saved: int | None, *, asked: bool
) -> None:
    track = Track(key="z", artist="EKV", title="Zemlja")
    searches = {} if saved is None else {search_key(track): [musicbrainz_recording("r")] * saved}
    assert MusicBrainzData(searches=searches).needs_search(track) is asked
    wider = [{SEARCHED_FOR: SEARCH_LIMIT, **musicbrainz_recording("r")}] * 25
    assert not MusicBrainzData(searches={search_key(track): wider}).needs_search(track)


def test_a_search_once_asked_by_a_title_naming_its_version_is_asked_again_once() -> None:
    featured = Track(key="f", artist="Coolio", title="Gangsta's Paradise (feat. L.V.)")
    plain = Track(key="p", artist="Coolio", title="Gangsta's Paradise")
    saved = {search_key(featured): []}
    assert MusicBrainzData(searches=saved).needs_search(featured)
    assert not MusicBrainzData(searches=saved).needs_search(plain)
    asked = MusicBrainzData(searches=saved, plain_searches={search_key(featured)})
    assert not asked.needs_search(featured)


def test_a_search_skips_other_takes_and_within_a_year_takes_the_most_released() -> None:
    blur = ("blur", "Blur")

    def take(mbid: str, released: str, out: int, disambiguation: str = "") -> Record:
        releases = [musicbrainz_release(released, "GB")] * out
        return musicbrainz_recording(
            mbid,
            blur,
            released=released,
            title="The Universal",
            releases=releases,
            disambiguation=disambiguation,
        )

    found = [
        take("budokan", "1995", 1, "live, 1995-11-08: Budokan, Tokyo"),
        take("promo", "1995", 1),
        take("single", "1995-09-06", 83),
        take("video", "1994", 1, "music video"),
    ]

    def picked(title: str, among: list[Record]) -> str | None:
        data = MusicBrainzData(searches={"blur|the universal": among})
        recording = data.recording(Track(key="u", artist="Blur", title=title))
        return recording.id if recording else None

    assert picked("The Universal", found) == "single"
    assert picked("The Universal", found[:1]) is None
    assert picked("The Universal (Live)", found[:1]) == "budokan"
    # A take its own title calls live, with nothing in its disambiguation, is one too.
    wembley = {**take("wembley", "1986", 9), "title": "The Universal - Live at Wembley"}
    assert picked("The Universal", [wembley]) is None
    assert picked("The Universal (uživo)", [take("beograd", "1984", 1, "uživo, Beograd")]) == (
        "beograd"
    )
    assert picked("The Universal", [take("beograd", "1984", 1, "uživo, Beograd")]) is None


@pytest.mark.parametrize(
    ("scanned", "first_release"),
    [
        ("1971", ("1971", None)),
        ("1994", ("1994", "IT")),
        ("1999", ("1994", "IT")),
        (None, ("1994", "IT")),
        ("n/a", ("1994", "IT")),
        ("1", ("1994", "IT")),
        ("2999", ("1994", "IT")),
    ],
    ids=["earlier-scan", "same-year", "later-scan", "no-scan", "not-a-year", "year-1", "future"],
)
def test_a_scan_dated_before_the_recording_first_came_out_gives_the_year_and_no_place(
    scanned: str | None, first_release: tuple[str, str | None]
) -> None:
    """MusicBrainz often has a reissue's recording of a song, first out on a compilation."""
    compilation = musicbrainz_recording(
        "comp", (EKV, "EKV"), released="1994", releases=[musicbrainz_release("1994", "IT")]
    )
    data = MusicBrainzData(recordings={ISRC: [compilation]})
    found = data.song_facts(song(ISRC).model_copy(update={"released": scanned}))
    assert found is not None
    assert (found.first_released, found.first_released_in) == first_release


def test_a_scan_year_dates_a_recording_musicbrainz_has_no_date_for() -> None:
    undated = musicbrainz_recording("r", (EKV, "EKV"), released="")
    data = MusicBrainzData(recordings={ISRC: [undated]})
    found = data.song_facts(song(ISRC).model_copy(update={"released": "1975"}))
    assert found is not None
    assert (found.first_released, found.first_released_in) == ("1975", None)


def test_a_release_dated_by_its_year_alone_leaves_a_dated_first_release_unplaced() -> None:
    releases = [musicbrainz_release("1986-03-01", "GB"), musicbrainz_release("1986", "US")]
    raw = musicbrainz_recording("r", released="1986-03-01", releases=releases)
    assert Recording.model_validate(raw).first_released_in is None
    raw = musicbrainz_recording("r", released="1986-03-01", releases=releases[:1])
    assert Recording.model_validate(raw).first_released_in == "GB"


async def test_isrcs_asked_before_releases_were_asked_for_are_asked_again(tmp_path) -> None:
    store = JsonStore(tmp_path)
    old = musicbrainz_recording("rec-1", (EKV, "Ekatarina Velika"))
    old.pop("releases")
    store.write(MB_RECORDINGS, {ISRC: [old], "GBAAA0000001": []})
    lookups = FakeMusicBrainz()
    lookups.recordings_by_isrc[ISRC][0]["releases"] = [musicbrainz_release("1986", "YU")]
    found = await MusicBrainzFacts(store, lookups).song_facts([song(ISRC), song("GBAAA0000001")])
    assert lookups.asked[0] == ISRC
    assert "GBAAA0000001" not in lookups.asked
    assert found[f"k{ISRC}"].first_released_in == "YU"
