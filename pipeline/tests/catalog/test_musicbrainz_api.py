from pathlib import Path

import httpx
import pytest
import respx

from on_air.catalog.musicbrainz import SEARCH_LIMIT, SEARCHED_FOR
from on_air.catalog.musicbrainz_api import API, MAX_ATTEMPTS, MusicBrainz
from on_air.domain.models import Track
from on_air.services.musicbrainz import MusicBrainzFacts
from on_air.storage import MB_RECORDINGS, JsonStore
from on_air.throttle import Throttle
from tests.factories import ISRC, musicbrainz_found, musicbrainz_recording


@respx.mock
async def test_searches_by_quoted_title_and_artist() -> None:
    route = respx.get(f"{API}/recording").respond(json={"recordings": [musicbrainz_recording("r")]})
    track = Track(key="k", artist='Say "Hi"', title="A\\B")
    async with httpx.AsyncClient() as http:
        found = await MusicBrainz(http, Throttle(0)).search(track)
    assert [(raw["id"], raw[SEARCHED_FOR]) for raw in found] == [("r", SEARCH_LIMIT)]
    params = route.calls.last.request.url.params
    assert params["query"] == 'recording:"A\\\\B" AND artist:"Say \\"Hi\\""'
    assert params["limit"] == str(SEARCH_LIMIT)


@respx.mock
async def test_searches_by_the_title_without_the_parts_naming_its_version() -> None:
    route = respx.get(f"{API}/recording").respond(json={"recordings": []})
    track = Track(key="k", artist="Coolio", title="Gangsta's Paradise (feat. L.V.) - 2011 Remaster")
    async with httpx.AsyncClient() as http:
        await MusicBrainz(http, Throttle(0)).search(track)
    query = route.calls.last.request.url.params["query"]
    assert query == 'recording:"Gangsta\'s Paradise" AND artist:"Coolio"'


@respx.mock
async def test_finds_artists_by_quoted_name() -> None:
    route = respx.get(f"{API}/artist").respond(
        json={"artists": [musicbrainz_found("a", "Azra", 100)]}
    )
    async with httpx.AsyncClient() as http:
        found = await MusicBrainz(http, Throttle(0)).find_artist("Azra")
    assert found == [musicbrainz_found("a", "Azra", 100)]
    assert route.calls.last.request.url.params["query"] == 'artist:"Azra"'


@respx.mock
async def test_a_busy_answer_is_asked_again_without_slowing_the_pace() -> None:
    route = respx.get(f"{API}/isrc/{ISRC}").mock(
        side_effect=[
            httpx.Response(503),
            httpx.Response(503, headers={"Retry-After": "0"}),
            httpx.Response(200, json={"recordings": [musicbrainz_recording("rec-1")]}),
        ]
    )
    throttle = Throttle(0.01)
    async with httpx.AsyncClient() as http:
        found = await MusicBrainz(http, throttle).recordings(ISRC)
    assert [raw["id"] for raw in found] == ["rec-1"]
    assert route.call_count == 3
    assert throttle.interval_s == 0.01
    assert route.calls.last.request.headers["User-Agent"].startswith("on-air/")
    assert route.calls.last.request.url.params["inc"] == "artist-credits+releases"


@respx.mock
async def test_a_dropped_connection_or_passing_server_error_is_asked_again() -> None:
    route = respx.get(f"{API}/isrc/{ISRC}").mock(
        side_effect=[
            httpx.ConnectError("reset"),
            httpx.Response(502, headers={"Retry-After": "0"}),
            httpx.Response(200, json={"recordings": [musicbrainz_recording("rec-1")]}),
        ]
    )
    async with httpx.AsyncClient() as http:
        found = await MusicBrainz(http, Throttle(0)).recordings(ISRC)
    assert [raw["id"] for raw in found] == ["rec-1"]
    assert route.call_count == 3


@respx.mock
async def test_an_unknown_artist_is_none() -> None:
    respx.get(f"{API}/artist/gone").respond(404)
    async with httpx.AsyncClient() as http:
        assert await MusicBrainz(http, Throttle(0)).artist("gone") is None


@respx.mock
async def test_an_answer_that_is_not_json_is_skipped_and_asked_again_next_load(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    route = respx.get(f"{API}/isrc/{ISRC}").respond(200, text="<html>Bad gateway</html>")
    respx.get(f"{API}/recording").respond(json={"recordings": []})
    store = JsonStore(tmp_path)
    song = Track(key="k", artist="EKV", title="Song", isrc=ISRC)
    async with httpx.AsyncClient() as http:
        facts = MusicBrainzFacts(store, MusicBrainz(http, Throttle(0)))
        assert await facts.song_facts([song]) == {}
        assert store.read(MB_RECORDINGS) is None
        assert "musicbrainz_lookup_skipped" in [r.message for r in caplog.records]
        route.respond(json={"recordings": []})
        await facts.song_facts([song])
    assert store.read(MB_RECORDINGS) == {ISRC: []}


@respx.mock
async def test_a_lasting_busy_answer_is_asked_six_times_waiting_at_most_a_minute(
    real_retries: list[float],
) -> None:
    route = respx.get(f"{API}/area/busy").respond(503, headers={"Retry-After": "600"})
    async with httpx.AsyncClient() as http:
        with pytest.raises(httpx.HTTPStatusError):
            await MusicBrainz(http, Throttle(0)).area("busy")
    assert route.call_count == MAX_ATTEMPTS == 6
    assert real_retries == [60.0] * 5


@respx.mock
async def test_a_busy_answer_without_a_wait_backs_off_longer_each_time(
    real_retries: list[float],
) -> None:
    respx.get(f"{API}/area/busy").respond(503)
    async with httpx.AsyncClient() as http:
        with pytest.raises(httpx.HTTPStatusError):
            await MusicBrainz(http, Throttle(0)).area("busy")
    assert real_retries == [1.0, 2.0, 4.0, 8.0, 16.0]


@respx.mock
async def test_a_recording_on_no_release_is_kept_as_having_none() -> None:
    bare = {"id": "rec-1", "title": "Song"}
    respx.get(f"{API}/isrc/{ISRC}").respond(200, json={"recordings": [bare]})
    async with httpx.AsyncClient() as http:
        found = await MusicBrainz(http, Throttle(0)).recordings(ISRC)
    assert found == [{"releases": [], **bare}]
