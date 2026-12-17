import math
from collections.abc import Mapping
from functools import partial
from typing import TypedDict, Unpack

import httpx
import stamina
from pydantic import JsonValue

from audio_scraper.throttle import Throttle

USER_AGENT = "Mozilla/5.0 (compatible; audio-scraper)"
NAMED_USER_AGENT = "audio-scraper/0.1 (personal radio tracklist project)"
RETRYABLE_STATUS = frozenset({429, 500, 502, 503, 504})
TIMEOUT_S = 30


def create_client() -> httpx.AsyncClient:
    return httpx.AsyncClient(
        timeout=TIMEOUT_S, follow_redirects=True, headers={"User-Agent": USER_AGENT}
    )


def named_client_headers() -> dict[str, str]:
    """Open data services (MusicBrainz, Wikimedia) ask every client to name itself, and
    throttle or block anonymous ones."""
    return {"User-Agent": NAMED_USER_AGENT}


def retry_after_s(response: httpx.Response) -> float | None:
    """The wait a refusal asks for, when it gives one in seconds."""
    try:
        seconds = float(response.headers.get("Retry-After", ""))
    except ValueError:
        return None
    return seconds if math.isfinite(seconds) and seconds >= 0 else None


def is_retryable(error: BaseException) -> bool | float:
    """A rate limit's Retry-After is how long to wait; stamina's short default backoff would
    exhaust every attempt within it."""
    if isinstance(error, httpx.HTTPStatusError):
        if error.response.status_code not in RETRYABLE_STATUS:
            return False
        wait_s = retry_after_s(error.response)
        return True if wait_s is None else wait_s
    return isinstance(error, httpx.TransportError)


class RequestOptions(TypedDict, total=False):
    params: Mapping[str, str]
    json: JsonValue
    headers: Mapping[str, str]


def is_rate_limited(error: BaseException) -> bool:
    return (
        isinstance(error, httpx.HTTPStatusError)
        and error.response.status_code == httpx.codes.TOO_MANY_REQUESTS
    )


async def _request_json_once(
    client: httpx.AsyncClient, method: str, url: str, **options: Unpack[RequestOptions]
) -> JsonValue:
    response = await client.request(method, url, **options)
    response.raise_for_status()
    return json_of(response)


retry_requests = stamina.retry(
    on=is_retryable, attempts=5, wait_initial=1.0, wait_max=60.0, timeout=300.0
)
request_json = retry_requests(_request_json_once)


@retry_requests
async def paced_request_json(
    throttle: Throttle,
    client: httpx.AsyncClient,
    method: str,
    url: str,
    **options: Unpack[RequestOptions],
) -> JsonValue:
    """Every attempt, retries included, waits its turn, so a refusal slows the next one."""
    return await throttle.paced(
        partial(_request_json_once, client, method, url, **options), refused=is_rate_limited
    )


def json_of(response: httpx.Response) -> JsonValue:
    """A body that isn't JSON, such as a proxy's error page, fails like any bad answer, so
    callers that skip failed requests skip this one too."""
    try:
        return response.json()
    except ValueError as error:
        message = "the answer is not JSON"
        raise httpx.DecodingError(message, request=response.request) from error


def post(url: str, *, headers: Mapping[str, str]) -> httpx.Response:
    """A single blocking request, for callers outside the async pipeline. Redirects are not
    followed, so the headers only ever reach the address given."""
    response = httpx.post(url, headers={"User-Agent": USER_AGENT, **headers}, timeout=TIMEOUT_S)
    response.raise_for_status()
    return response
