from typing import Any

import httpx
import stamina

USER_AGENT = "Mozilla/5.0 (compatible; audio-scraper)"
# Open data services (MusicBrainz, Wikimedia) ask every client to name itself, and throttle
# or block anonymous ones.
NAMED_USER_AGENT = "audio-scraper/0.1 (personal radio tracklist project)"
RETRYABLE_STATUS = frozenset({429, 500, 502, 503, 504})


def create_client() -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=30, follow_redirects=True, headers={"User-Agent": USER_AGENT})


def is_retryable(error: BaseException) -> bool | float:
    """A rate limit's Retry-After is how long to wait; stamina's short default backoff would
    exhaust every attempt within it."""
    if isinstance(error, httpx.HTTPStatusError):
        if error.response.status_code not in RETRYABLE_STATUS:
            return False
        retry_after = error.response.headers.get("Retry-After", "")
        return float(retry_after) if retry_after.isdigit() else True
    return isinstance(error, httpx.TransportError)


@stamina.retry(on=is_retryable, attempts=5, wait_initial=1.0, wait_max=60.0, timeout=300.0)
async def request_json(
    client: httpx.AsyncClient,
    method: str,
    url: str,
    **kwargs: Any,  # noqa: ANN401
) -> Any:  # noqa: ANN401
    response = await client.request(method, url, **kwargs)
    response.raise_for_status()
    return response.json()
