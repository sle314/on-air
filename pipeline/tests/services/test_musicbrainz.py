import httpx
import pytest
import respx
from pydantic import JsonValue

from audio_scraper.catalog.facts import ArtistFacts, SongFacts
from audio_scraper.catalog.musicbrainz import API, MusicBrainz, MusicBrainzData, Record
from audio_scraper.domain.models import Track
from audio_scraper.services.musicbrainz import MusicBrainzFacts, read_musicbrainz
from audio_scraper.storage import JsonStore
from audio_scraper.throttle import Throttle

ISRC = "YUA018600001"
EKV = "ekv-id"
GONE = "gone-id"


def recording(
    mbid: str, *artists: tuple[str, str], released: str = "1986", title: str = "Song"
) -> Record:
    credit: list[JsonValue] = [
        {"name": name, "artist": {"id": artist, "name": name}} for artist, name in artists
    ]
    return {"id": mbid, "title": title, "first-release-date": released, "artist-credit": credit}


def area(area_id: str, kind: str, codes: list[str], parent: str | None = None) -> Record:
    relations: list[JsonValue] = (
        [{"type": "part of", "direction": "backward", "area": {"id": parent}}] if parent else []
    )
    return {"id": area_id, "type": kind, "iso-3166-1-codes": list(codes), "relations": relations}


class FakeMusicBrainz:
    def __init__(self, failing: set[str] | None = None) -> None:
        self.asked: list[str] = []
        self.failing = failing or set()
        self.recordings_by_isrc = {ISRC: [recording("rec-1", (EKV, "Ekatarina Velika"))]}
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
    found = await MusicBrainzFacts(store, failing).song_facts([song(ISRC)])
    assert found[f"k{ISRC}"].artists[0].country is None
    lookups = FakeMusicBrainz()
    found = await MusicBrainzFacts(store, lookups).song_facts([song(ISRC)])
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
        recording("cover", ("x", "Someone Else"), released="1990", title="Zemlja"),
        recording("other", (EKV, "Ekatarina Velika"), released="1985", title="Zemlja Snova"),
        recording("reissue", (EKV, "Ekatarina Velika"), released="2022", title="Zemlja"),
        recording("first", (EKV, "Ekatarina Velika"), released="1987-05", title="Zemlja"),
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


@respx.mock
async def test_searches_by_quoted_title_and_artist() -> None:
    route = respx.get(f"{API}/recording").respond(json={"recordings": [recording("r")]})
    track = Track(key="k", artist='Say "Hi"', title="A\\B")
    async with httpx.AsyncClient() as http:
        found = await MusicBrainz(http, Throttle(0)).search(track)
    assert [raw["id"] for raw in found] == ["r"]
    query = route.calls.last.request.url.params["query"]
    assert query == 'recording:"A\\\\B" AND artist:"Say \\"Hi\\""'


def named(mbid: str, name: str, score: int) -> Record:
    return {"id": mbid, "name": name, "score": score}


@pytest.mark.parametrize(
    ("found", "taken"),
    [
        ([named("reggae", "Bob Marley", 100), named("comedian", "Bob Marley", 87)], "reggae"),
        ([named("band", "Bob Marley & The Wailers", 100), named("solo", "Bob Marley", 80)], "solo"),
        ([named("one", "Pips", 83), named("two", "Pips", 83)], None),
        ([named("tribute", "Not Bob Marley", 100)], None),
        ([], None),
    ],
)
def test_an_artist_is_taken_by_name_only_when_it_surely_is_that_one(
    found: list[Record], taken: str | None
) -> None:
    data = MusicBrainzData(artist_searches={"bob marley": found, "pips": found})
    assert data.artist_named("Bob Marley") == taken
    assert data.artist_named("PIPS") == (taken if found and found[0]["name"] == "Pips" else None)


async def test_artists_no_song_ties_are_found_by_name_with_when_their_band_formed(tmp_path) -> None:
    lookups = FakeMusicBrainz()
    lookups.found_by_name["Azra"] = [named("azra", "Azra", 100)]
    lookups.artists_by_id["azra"] = {
        "id": "azra",
        "type": "Group",
        "country": "HR",
        "life-span": {"begin": "1977"},
        "relations": [],
    }
    lookups.found_by_name["Arsen"] = [named("arsen", "Arsen", 100)]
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


@respx.mock
async def test_finds_artists_by_quoted_name() -> None:
    route = respx.get(f"{API}/artist").respond(json={"artists": [named("a", "Azra", 100)]})
    async with httpx.AsyncClient() as http:
        found = await MusicBrainz(http, Throttle(0)).find_artist("Azra")
    assert found == [named("a", "Azra", 100)]
    assert route.calls.last.request.url.params["query"] == 'artist:"Azra"'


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
        recordings={ISRC: [recording("late", released="2006"), recording("first", released="1986")]}
    )
    earliest = data.recording(song(ISRC))
    assert earliest is not None
    assert earliest.id == "first"


@respx.mock
async def test_a_busy_answer_is_asked_again_without_slowing_the_pace() -> None:
    route = respx.get(f"{API}/isrc/{ISRC}").mock(
        side_effect=[
            httpx.Response(503),
            httpx.Response(503, headers={"Retry-After": "0"}),
            httpx.Response(200, json={"recordings": [recording("rec-1")]}),
        ]
    )
    throttle = Throttle(0.01)
    async with httpx.AsyncClient() as http:
        found = await MusicBrainz(http, throttle, first_pause_s=0).recordings(ISRC)
    assert [raw["id"] for raw in found] == ["rec-1"]
    assert route.call_count == 3
    assert throttle.interval_s == 0.01
    assert route.calls.last.request.headers["User-Agent"].startswith("audio-scraper/")


@respx.mock
async def test_an_unknown_artist_is_none_and_lasting_refusals_raise() -> None:
    respx.get(f"{API}/artist/gone").respond(404)
    respx.get(f"{API}/area/busy").respond(503)
    async with httpx.AsyncClient() as http:
        musicbrainz = MusicBrainz(http, Throttle(0), first_pause_s=0)
        assert await musicbrainz.artist("gone") is None
        with pytest.raises(httpx.HTTPStatusError):
            await musicbrainz.area("busy")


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
