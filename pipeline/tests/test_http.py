import httpx
import pytest

from audio_scraper.http import is_retryable, retry_after_s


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
