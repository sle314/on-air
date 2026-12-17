import httpx
import pytest
import respx

from audio_scraper.catalog.musicbrainz_api import API, MusicBrainz
from audio_scraper.domain.models import Track
from audio_scraper.throttle import Throttle
from tests.factories import ISRC, musicbrainz_found, musicbrainz_recording


@respx.mock
async def test_searches_by_quoted_title_and_artist() -> None:
    route = respx.get(f"{API}/recording").respond(json={"recordings": [musicbrainz_recording("r")]})
    track = Track(key="k", artist='Say "Hi"', title="A\\B")
    async with httpx.AsyncClient() as http:
        found = await MusicBrainz(http, Throttle(0)).search(track)
    assert [raw["id"] for raw in found] == ["r"]
    query = route.calls.last.request.url.params["query"]
    assert query == 'recording:"A\\\\B" AND artist:"Say \\"Hi\\""'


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
    assert route.calls.last.request.headers["User-Agent"].startswith("audio-scraper/")


@respx.mock
async def test_an_unknown_artist_is_none_and_lasting_refusals_raise() -> None:
    respx.get(f"{API}/artist/gone").respond(404)
    respx.get(f"{API}/area/busy").respond(503)
    async with httpx.AsyncClient() as http:
        musicbrainz = MusicBrainz(http, Throttle(0))
        assert await musicbrainz.artist("gone") is None
        with pytest.raises(httpx.HTTPStatusError):
            await musicbrainz.area("busy")
