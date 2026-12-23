import httpx

from on_air.http import TIMEOUT_S, named_client_headers, paced_request_json
from on_air.setlists.answers import SetlistPage
from on_air.setlists.budget import DailyBudget
from on_air.throttle import Throttle

API = "https://api.setlist.fm/rest/1.0"
# How rows loaded from its answers name where they came from.
SOURCE = "setlistfm"


def create_setlistfm_client(api_key: str, budget: DailyBudget) -> httpx.AsyncClient:
    """Every request sent, retries included, is counted against the day's budget."""

    async def spend(_: httpx.Request) -> None:
        budget.spend()

    return httpx.AsyncClient(
        timeout=TIMEOUT_S,
        # Not followed, so the key only ever reaches setlist.fm.
        follow_redirects=False,
        headers={**named_client_headers(), "x-api-key": api_key, "Accept": "application/json"},
        event_hooks={"request": [spend]},
    )


class SetlistFm:
    """setlist.fm's API, at the two requests a second it allows."""

    def __init__(self, http: httpx.AsyncClient, throttle: Throttle) -> None:
        self._http = http
        self._throttle = throttle

    async def setlists(self, mbid: str, page: int) -> SetlistPage | None:
        """One page of an artist's setlists, newest first; None past the last one."""
        try:
            answer = await paced_request_json(
                self._throttle,
                self._http,
                "GET",
                f"{API}/artist/{mbid}/setlists",
                params={"p": str(page)},
            )
        except httpx.HTTPStatusError as error:
            # Its answer for an artist with no setlists, and for a page past the last.
            if error.response.status_code == httpx.codes.NOT_FOUND:
                return None
            raise
        return SetlistPage.model_validate(answer)
