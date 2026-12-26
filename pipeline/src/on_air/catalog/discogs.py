import re
from collections.abc import Iterable
from typing import Protocol

import httpx
from pydantic import Field

from on_air.answers import Lenient, Record
from on_air.domain.text import artist_match_key
from on_air.http import TIMEOUT_S, named_client_headers, paced_request_json
from on_air.throttle import Throttle

SERVICE = "discogs"
API = "https://api.discogs.com"
# Discogs allows 60 requests a minute with a token.
INTERVAL_S = 1.0
RELEASES_PER_SEARCH = 3
# Discogs tells namesakes apart with a number in brackets: "KIM (15)".
_NAMESAKE_NUMBER = re.compile(r"\s+\(\d+\)$")


def create_discogs_client(token: str) -> httpx.AsyncClient:
    return httpx.AsyncClient(
        timeout=TIMEOUT_S,
        # Not followed, so the token only ever reaches Discogs.
        follow_redirects=False,
        headers={**named_client_headers(), "Authorization": f"Discogs token={token}"},
    )


class DiscogsLookups(Protocol):
    async def releases(self, artist: str, title: str) -> list[int]: ...
    async def release_artists(self, release_id: int) -> list[Record] | None: ...


class _Result(Lenient):
    id: int


class _Search(Lenient):
    results: list[_Result] = Field(default_factory=list)


class _Credit(Lenient):
    id: int
    name: str
    anv: str = ""


class _Track(Lenient):
    artists: list[_Credit] = Field(default_factory=list)


class _Release(Lenient):
    artists: list[_Credit] = Field(default_factory=list)
    tracklist: list[_Track] = Field(default_factory=list)


class Discogs:
    """Discogs' database: the releases with a song, and who is credited on each."""

    def __init__(self, http: httpx.AsyncClient, throttle: Throttle) -> None:
        self._http = http
        self._throttle = throttle

    async def releases(self, artist: str, title: str) -> list[int]:
        """The releases Discogs finds with this artist and song, best first."""
        params = {"type": "release", "artist": artist, "track": title, "per_page": "5"}
        answer = await paced_request_json(
            self._throttle, self._http, "GET", f"{API}/database/search", params=params
        )
        return [found.id for found in _Search.model_validate(answer).results[:RELEASES_PER_SEARCH]]

    async def release_artists(self, release_id: int) -> list[Record] | None:
        """Every artist the release credits, on the release or on one of its tracks, as
        {"id", "name", "anv"} (the name the release writes them under); None when it's gone."""
        try:
            answer = await paced_request_json(
                self._throttle, self._http, "GET", f"{API}/releases/{release_id}"
            )
        except httpx.HTTPStatusError as error:
            if error.response.status_code == httpx.codes.NOT_FOUND:
                return None
            raise
        release = _Release.model_validate(answer)
        credited = [
            *release.artists,
            *(credit for track in release.tracklist for credit in track.artists),
        ]
        return [credit.model_dump() for credit in credited]


def artist_id(name: str, credited: Iterable[Record]) -> int | None:
    """The one Discogs artist these credits name as ours, by its name or the name a release
    writes it under; None when none or several do."""
    wanted = artist_match_key(name)
    found = {
        credit.id
        for credit in map(_Credit.model_validate, credited)
        if wanted
        in {artist_match_key(_NAMESAKE_NUMBER.sub("", credit.name)), artist_match_key(credit.anv)}
    }
    return found.pop() if len(found) == 1 else None
