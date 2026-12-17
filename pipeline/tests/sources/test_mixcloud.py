import json

import httpx
import pytest
import respx

from audio_scraper.sources.base import ReferenceUnavailableError
from audio_scraper.sources.mixcloud.client import API_URL, GRAPHQL_URL, MixcloudClient
from audio_scraper.sources.mixcloud.mapping import key_from_url
from audio_scraper.sources.mixcloud.source import MixcloudSource
from tests.factories import episode
from tests.fakes import UNTHROTTLED, FakeClock

KEY = "/yammatFM_shows/glazbeni-kurikulum-borisa-joki%C4%87a-11122026/"
URL = f"https://www.mixcloud.com{KEY}"
CLOUDCAST = {
    "key": KEY,
    "url": URL,
    "name": "GLAZBENI KURIKULUM BORISA JOKIĆA - 11.12.2026.",
    "created_time": "2026-12-11T11:36:10Z",
    "audio_length": 6977,
    "tags": [{"name": "Radio"}],
    "pictures": {"extra_large": "https://img/600.jpg", "1024wx1024h": "https://img/1024.jpg"},
}


@pytest.fixture
async def source():
    async with httpx.AsyncClient() as http:
        yield MixcloudSource(MixcloudClient(http, UNTHROTTLED))


@pytest.mark.parametrize(
    "url",
    [
        f"https://www.mixcloud.com{KEY}",
        "https://www.mixcloud.com/yammatFM_shows/glazbeni-kurikulum-borisa-jokića-11122026",
        f"https://m.mixcloud.com{KEY}?utm=1",
    ],
)
def test_key_from_url_normalizes_encoding_and_slashes(url: str) -> None:
    assert key_from_url(url) == KEY


def test_handles_only_mixcloud_urls(source: MixcloudSource) -> None:
    assert source.handles(f"https://www.mixcloud.com{KEY}")
    assert not source.handles("https://soundcloud.com/a/b")


@respx.mock
async def test_episode_maps_cloudcast(source: MixcloudSource) -> None:
    respx.get(f"{API_URL}{KEY}").respond(json=CLOUDCAST)
    found = await source.episode(URL)
    assert (found.external_id, found.duration_s, found.tags) == (KEY, 6977, ("Radio",))
    assert found.published_at.isoformat() == "2026-12-11T11:36:10+00:00"
    assert found.image_url == "https://img/1024.jpg"


@respx.mock
async def test_account_episodes_follows_paging(source: MixcloudSource) -> None:
    second_page = f"{API_URL}/user/cloudcasts/?limit=100&offset=100"
    respx.get(f"{API_URL}/user/cloudcasts/", params={"offset": "0"}).respond(
        json={"data": [CLOUDCAST], "paging": {"next": second_page}}
    )
    other = {**CLOUDCAST, "key": "/user/other/"}
    respx.get(second_page).respond(json={"data": [other], "paging": {}})
    found = [e async for e in source.account_episodes("user")]
    assert [e.external_id for e in found] == [CLOUDCAST["key"], "/user/other/"]


@respx.mock
async def test_paging_skips_repeats_and_stops_on_an_empty_page(source: MixcloudSource) -> None:
    pages = [f"{API_URL}/user/cloudcasts/?limit=100&offset={n}" for n in (100, 200)]
    respx.get(f"{API_URL}/user/cloudcasts/", params={"offset": "0"}).respond(
        json={"data": [CLOUDCAST], "paging": {"next": pages[0]}}
    )
    respx.get(pages[0]).respond(json={"data": [CLOUDCAST], "paging": {"next": pages[1]}})
    respx.get(pages[1]).respond(json={"data": [], "paging": {"next": pages[1]}})
    found = [e async for e in source.account_episodes("user")]
    assert len(found) == 1


@respx.mock
async def test_reference_tracklist_queries_graphql(source: MixcloudSource) -> None:
    sections = [
        {"__typename": "ChapterSection"},
        {"__typename": "TrackSection", "startSeconds": 60, "artistName": "A", "songName": "S"},
    ]
    route = respx.post(GRAPHQL_URL).respond(
        json={"data": {"cloudcastLookup": {"sections": sections}}}
    )
    tracks = await source.reference_tracklist(episode().model_copy(update={"external_id": KEY}))
    assert [(t.artist, t.title, t.start_s) for t in tracks] == [("A", "S", 60)]
    lookup = json.loads(route.calls.last.request.content)["variables"]["lookup"]
    assert lookup == {
        "username": "yammatFM_shows",
        "slug": "glazbeni-kurikulum-borisa-jokića-11122026",
    }


@respx.mock
async def test_missing_cloudcast_has_no_reference_tracks(source: MixcloudSource) -> None:
    respx.post(GRAPHQL_URL).respond(json={"data": {"cloudcastLookup": None}})
    assert await source.reference_tracklist(episode()) == []


@respx.mock
async def test_retries_rate_limited_requests(source: MixcloudSource) -> None:
    route = respx.get(f"{API_URL}{KEY}")
    route.side_effect = [httpx.Response(429), httpx.Response(200, json=CLOUDCAST)]
    assert (await source.episode(URL)).external_id == KEY
    assert route.call_count == 2


@respx.mock
async def test_graphql_errors_make_reference_unavailable(source: MixcloudSource) -> None:
    respx.post(GRAPHQL_URL).respond(json={"errors": [{"message": "boom"}], "data": None})
    with pytest.raises(ReferenceUnavailableError):
        await source.reference_tracklist(episode())


@respx.mock
async def test_http_failures_make_reference_unavailable(source: MixcloudSource) -> None:
    respx.post(GRAPHQL_URL).respond(status_code=503)
    with pytest.raises(ReferenceUnavailableError):
        await source.reference_tracklist(episode())


@respx.mock
async def test_non_json_reply_makes_reference_unavailable(source: MixcloudSource) -> None:
    respx.post(GRAPHQL_URL).respond(text="<html>blocked</html>")
    with pytest.raises(ReferenceUnavailableError):
        await source.reference_tracklist(episode())


@respx.mock
async def test_a_track_without_its_names_is_left_out_of_the_tracklist(
    source: MixcloudSource,
) -> None:
    sections = [
        {"__typename": "TrackSection", "startSeconds": 0, "artistName": None, "songName": "S"},
        {"__typename": "TrackSection", "startSeconds": 60, "songName": "S"},
        {"__typename": "TrackSection", "startSeconds": 120, "artistName": "A", "songName": "T"},
    ]
    respx.post(GRAPHQL_URL).respond(json={"data": {"cloudcastLookup": {"sections": sections}}})
    tracks = await source.reference_tracklist(episode())
    assert [(t.artist, t.title, t.start_s) for t in tracks] == [("A", "T", 120)]


@pytest.mark.parametrize(
    "payload",
    [
        {"data": {"cloudcastLookup": {"sections": [None]}}},
        ["not", "an", "object"],
    ],
)
@respx.mock
async def test_malformed_sections_make_reference_unavailable(
    source: MixcloudSource, payload: object
) -> None:
    respx.post(GRAPHQL_URL).respond(json=payload)
    with pytest.raises(ReferenceUnavailableError):
        await source.reference_tracklist(episode())


@respx.mock
async def test_an_upload_still_processing_is_left_out(source: MixcloudSource) -> None:
    processing = {**CLOUDCAST, "key": "/user/new/", "audio_length": None}
    respx.get(f"{API_URL}/user/cloudcasts/", params={"offset": "0"}).respond(
        json={"data": [processing, CLOUDCAST], "paging": {}}
    )
    found = [e.external_id async for e in source.account_episodes("user")]
    assert found == [CLOUDCAST["key"]]


@respx.mock
async def test_items_without_a_key_and_pages_without_data(source: MixcloudSource) -> None:
    respx.get(f"{API_URL}/user/cloudcasts/", params={"offset": "0"}).respond(
        json={"data": [None, {"name": "no key"}, CLOUDCAST], "paging": {"next": f"{API_URL}/next"}}
    )
    respx.get(f"{API_URL}/next").respond(json={"paging": {"next": f"{API_URL}/next"}})
    found = [e.external_id async for e in source.account_episodes("user")]
    assert found == [CLOUDCAST["key"]]


@respx.mock
async def test_paging_stops_when_a_page_brings_nothing_new(source: MixcloudSource) -> None:
    looping = f"{API_URL}/user/cloudcasts/?limit=100&offset=100"
    respx.get(f"{API_URL}/user/cloudcasts/", params={"offset": "0"}).respond(
        json={"data": [CLOUDCAST], "paging": {"next": looping}}
    )
    route = respx.get(looping).respond(json={"data": [CLOUDCAST], "paging": {"next": looping}})
    found = [e.external_id async for e in source.account_episodes("user")]
    assert found == [CLOUDCAST["key"]]
    assert route.call_count == 1


@respx.mock
@pytest.mark.parametrize(
    "elsewhere",
    ["https://example.com/user/cloudcasts/?offset=100", "http://api.mixcloud.com/user/?offset=1"],
)
async def test_paging_never_leaves_the_api(source: MixcloudSource, elsewhere: str) -> None:
    respx.get(f"{API_URL}/user/cloudcasts/", params={"offset": "0"}).respond(
        json={"data": [CLOUDCAST], "paging": {"next": elsewhere}}
    )
    found = [e.external_id async for e in source.account_episodes("user")]
    assert found == [CLOUDCAST["key"]]
    assert len(respx.calls) == 1


@respx.mock
async def test_requests_are_paced_and_a_rate_limit_slows_them() -> None:
    route = respx.get(f"{API_URL}{KEY}")
    route.side_effect = [
        httpx.Response(200, json=CLOUDCAST),
        httpx.Response(429),
        httpx.Response(200, json=CLOUDCAST),
    ]
    clock = FakeClock()
    async with httpx.AsyncClient() as http:
        client = MixcloudClient(http, clock.throttle(1.0))
        await client.cloudcast(KEY)
        await client.cloudcast(KEY)
    assert clock.slept == [1.0, 2.0]
