import httpx
import pytest
import respx
from pydantic import JsonValue

from audio_scraper.http import is_retryable, paced_request_json, retry_after_s
from audio_scraper.throttle import Throttle


def test_rate_limit_waits_as_long_as_retry_after_asks() -> None:
    request = httpx.Request("GET", "https://example.com")
    response = httpx.Response(429, headers={"Retry-After": "30"}, request=request)
    error = httpx.HTTPStatusError("limited", request=request, response=response)
    assert is_retryable(error) == 30.0


@pytest.mark.parametrize(
    ("header", "wait_s"), [("2.5", 2.5), ("0", 0.0), ("-1", None), ("nan", None), ("soon", None)]
)
def test_retry_after_is_read_only_as_seconds(header: str, wait_s: float | None) -> None:
    response = httpx.Response(503, headers={"Retry-After": header})
    assert retry_after_s(response) == wait_s


URL = "https://api.example/answer"


async def ask() -> JsonValue:
    async with httpx.AsyncClient() as http:
        return await paced_request_json(Throttle(0, max_interval_s=0), http, "GET", URL)


@respx.mock
@pytest.mark.parametrize("status", [400, 403, 404])
async def test_a_client_error_is_not_asked_again(status: int, real_retries: list[float]) -> None:
    route = respx.get(URL).respond(status)
    with pytest.raises(httpx.HTTPStatusError):
        await ask()
    assert (route.call_count, real_retries) == (1, [])


@respx.mock
async def test_a_server_error_is_asked_five_times_in_all(real_retries: list[float]) -> None:
    route = respx.get(URL).respond(503)
    with pytest.raises(httpx.HTTPStatusError):
        await ask()
    assert route.call_count == 5
    assert len(real_retries) == 4


@respx.mock
async def test_a_dropped_connection_is_asked_again(real_retries: list[float]) -> None:
    route = respx.get(URL).mock(
        side_effect=[httpx.ConnectError("reset"), httpx.Response(200, json=1)]
    )
    assert await ask() == 1
    assert (route.call_count, len(real_retries)) == (2, 1)


@respx.mock
async def test_a_rate_limit_waits_what_it_asks_within_the_time_allowed(
    real_retries: list[float],
) -> None:
    route = respx.get(URL).mock(
        side_effect=[
            httpx.Response(429, headers={"Retry-After": "90"}),
            httpx.Response(200, json=1),
        ]
    )
    assert await ask() == 1
    assert (route.call_count, real_retries) == (2, [90.0])


@respx.mock
async def test_a_wait_longer_than_the_time_allowed_gives_up_at_once(
    real_retries: list[float],
) -> None:
    route = respx.get(URL).respond(429, headers={"Retry-After": "301"})
    with pytest.raises(httpx.HTTPStatusError):
        await ask()
    assert (route.call_count, real_retries) == (1, [])


@respx.mock
async def test_an_answer_that_is_not_json_is_a_failed_request() -> None:
    respx.get(URL).respond(200, text="<html>")
    with pytest.raises(httpx.DecodingError):
        await ask()
