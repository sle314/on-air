from pathlib import Path

import httpx
import pytest
import respx

from audio_scraper.catalog import apple
from audio_scraper.catalog.apple import LOOKUP_URL, AppleArtists
from audio_scraper.services.catalog import refresh_catalog
from audio_scraper.storage import ARTIST_NAMES, JsonStore
from tests.factories import track
from tests.fakes import FakeDetails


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
        assert await AppleArtists(http).names(["1", "2", "3"]) == {"1": "One"}
    assert [call.request.url.params["id"] for call in route.calls] == ["1,2", "3"]


@respx.mock
async def test_an_answer_that_is_not_json_skips_the_names_until_the_next_load(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    respx.get(LOOKUP_URL).respond(200, text="<html>Service Unavailable</html>")
    store = JsonStore(tmp_path)
    tracks = [track("shazam:1").model_copy(update={"apple_artist_id": "9"})]
    async with httpx.AsyncClient() as http:
        catalog = await refresh_catalog(store, tracks, FakeDetails({}), AppleArtists(http))
    assert dict(catalog.artist_names) == {}
    assert store.read(ARTIST_NAMES) is None
    assert [r.message for r in caplog.records] == ["artist_names_skipped"]
