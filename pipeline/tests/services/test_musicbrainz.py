import httpx
import pytest
import respx
from pydantic import JsonValue

from audio_scraper.catalog.musicbrainz import API, MusicBrainz, MusicBrainzData, Record
from audio_scraper.domain.models import Track
from audio_scraper.services.musicbrainz import read_musicbrainz, refresh_musicbrainz
from audio_scraper.storage import JsonStore
from audio_scraper.throttle import Throttle

ISRC = "YUA018600001"
EKV = "ekv-id"
GONE = "gone-id"


def recording(isrc_id: str, *artists: tuple[str, str], released: str = "1986") -> Record:
    credit: list[JsonValue] = [
        {"name": name, "artist": {"id": mbid, "name": name}} for mbid, name in artists
    ]
    return {"id": isrc_id, "first-release-date": released, "artist-credit": credit}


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
            EKV: {"id": EKV, "country": "YU", "begin-area": {"id": "belgrade"}},
        }
        self.areas_by_id = {
            "belgrade": area("belgrade", "City", [], parent="serbia"),
            "serbia": area("serbia", "Country", ["RS"]),
        }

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


def song(isrc: str | None) -> Track:
    return Track(key=f"k{isrc}", artist="EKV", title="Song", isrc=isrc)


async def test_finds_a_state_today_through_where_an_artist_started(tmp_path) -> None:
    store = JsonStore(tmp_path)
    lookups = FakeMusicBrainz()
    found = await refresh_musicbrainz(store, [song(ISRC), song(None)], lookups)
    assert lookups.asked == [ISRC, EKV, "belgrade", "serbia"]
    assert found.state(EKV) == "RS"
    assert read_musicbrainz(store) == found
    again = FakeMusicBrainz()
    await refresh_musicbrainz(store, [song(ISRC)], again)
    assert again.asked == []


async def test_remembers_what_musicbrainz_doesnt_know(tmp_path) -> None:
    store = JsonStore(tmp_path)
    await refresh_musicbrainz(store, [song("GBAAA0000001")], FakeMusicBrainz())
    lookups = FakeMusicBrainz()
    found = await refresh_musicbrainz(store, [song("GBAAA0000001")], lookups)
    assert (lookups.asked, found.recording("GBAAA0000001")) == ([], None)


async def test_a_failed_lookup_is_asked_again_next_time(tmp_path) -> None:
    store = JsonStore(tmp_path)
    found = await refresh_musicbrainz(store, [song(ISRC)], FakeMusicBrainz(failing={EKV}))
    assert found.state(EKV) is None
    lookups = FakeMusicBrainz()
    found = await refresh_musicbrainz(store, [song(ISRC)], lookups)
    assert lookups.asked == [EKV, "belgrade", "serbia"]
    assert found.state(EKV) == "RS"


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
    earliest = data.recording(ISRC)
    assert earliest is not None
    assert earliest.id == "first"


@respx.mock
async def test_slows_down_and_asks_again_when_musicbrainz_says_too_fast() -> None:
    route = respx.get(f"{API}/isrc/{ISRC}").mock(
        side_effect=[
            httpx.Response(503),
            httpx.Response(200, json={"recordings": [recording("rec-1")]}),
        ]
    )
    throttle = Throttle(0, max_interval_s=0)
    async with httpx.AsyncClient() as http:
        found = await MusicBrainz(http, throttle).recordings(ISRC)
    assert [raw["id"] for raw in found] == ["rec-1"]
    assert route.call_count == 2
    assert route.calls.last.request.headers["User-Agent"].startswith("audio-scraper/")


@respx.mock
async def test_an_unknown_artist_is_none_and_lasting_refusals_raise() -> None:
    respx.get(f"{API}/artist/gone").respond(404)
    respx.get(f"{API}/area/busy").respond(503)
    async with httpx.AsyncClient() as http:
        musicbrainz = MusicBrainz(http, Throttle(0, max_interval_s=0))
        assert await musicbrainz.artist("gone") is None
        with pytest.raises(httpx.HTTPStatusError):
            await musicbrainz.area("busy")
