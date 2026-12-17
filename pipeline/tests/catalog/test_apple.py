from pathlib import Path

import httpx
import pytest
import respx

from audio_scraper.catalog import apple
from audio_scraper.catalog.apple import LOOKUP_URL, AppleArtists
from audio_scraper.services.catalog import refresh_catalog
from audio_scraper.storage import ARTIST_NAMES, JsonStore
from tests.factories import track
from tests.fakes import UNTHROTTLED, FakeClock, FakeDetails


@respx.mock
async def test_names_are_looked_up_in_batches(monkeypatch) -> None:
    monkeypatch.setattr(apple, "BATCH", 2)
    route = respx.get(LOOKUP_URL).mock(
        side_effect=[
            httpx.Response(
                200,
                json={
                    "results": [
                        {"wrapperType": "artist", "artistId": 1, "artistName": "One"},
                        {"wrapperType": "track", "artistId": 2, "artistName": "Song"},
                    ]
                },
            ),
            httpx.Response(200, json={"results": [{"wrapperType": "artist", "artistId": 3}]}),
        ]
    )
    async with httpx.AsyncClient() as http:
        found = [batch async for batch in AppleArtists(http, UNTHROTTLED).name_batches("123")]
    assert found == [(("1", "2"), {"1": "One"}), (("3",), {})]
    assert [call.request.url.params["id"] for call in route.calls] == ["1,2", "3"]


@respx.mock
async def test_an_answer_that_is_not_json_skips_the_names_until_the_next_load(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    respx.get(LOOKUP_URL).respond(200, text="<html>Service Unavailable</html>")
    store = JsonStore(tmp_path)
    tracks = [track("shazam:1").model_copy(update={"apple_artist_id": "9"})]
    async with httpx.AsyncClient() as http:
        catalog, _ = await refresh_catalog(
            store, tracks, FakeDetails({}), AppleArtists(http, UNTHROTTLED)
        )
    assert dict(catalog.artist_names) == {}
    assert store.read(ARTIST_NAMES) is None
    assert [r.message for r in caplog.records] == ["artist_names_skipped"]


@respx.mock
async def test_batches_are_spaced_out_and_a_refusal_slows_them(monkeypatch) -> None:
    monkeypatch.setattr(apple, "BATCH", 1)
    found = {"results": [{"wrapperType": "artist", "artistId": 1, "artistName": "One"}]}
    respx.get(LOOKUP_URL).mock(
        side_effect=[
            httpx.Response(200, json=found),
            httpx.Response(429),
            httpx.Response(200, json={"results": []}),
        ]
    )
    clock = FakeClock()
    async with httpx.AsyncClient() as http:
        _ = [batch async for batch in AppleArtists(http, clock.throttle(3.0)).name_batches("12")]
    assert clock.slept == [3.0, 6.0]
