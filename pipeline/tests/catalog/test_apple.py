import httpx
import respx

from audio_scraper.catalog import apple
from audio_scraper.catalog.apple import LOOKUP_URL, AppleArtists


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
