import logging

import httpx
import stamina

from on_air.answers import Record
from on_air.catalog.credits import search_title
from on_air.catalog.musicbrainz import SEARCH_LIMIT, SEARCHED_FOR
from on_air.domain.models import Track
from on_air.http import json_of, named_client_headers, retry_after_s
from on_air.throttle import Throttle

LOG = logging.getLogger(__name__)

API = "https://musicbrainz.org/ws/2"
MAX_ATTEMPTS = 6
MAX_PAUSE_S = 60.0
# The most a browse request may list at once.
BROWSE_LIMIT = 100


# Answers that say MusicBrainz is busy or briefly down, never that the request is wrong.
_PASSING = frozenset({500, 502, 503, 504})


def _is_busy(error: BaseException) -> bool | float:
    """MusicBrainz answers 503 when the whole service is busy, whatever our pace, so such a
    request waits longer each time and is asked again, while the pace stays the same; as is
    one that failed on the way or met a passing server error."""
    if isinstance(error, httpx.TransportError):
        return True
    if not (isinstance(error, httpx.HTTPStatusError) and error.response.status_code in _PASSING):
        return False
    wait_s = retry_after_s(error.response)
    return min(wait_s, MAX_PAUSE_S) if wait_s else True


class MusicBrainz:
    """MusicBrainz's free web service, at the one request a second it allows."""

    def __init__(self, http: httpx.AsyncClient, throttle: Throttle) -> None:
        self._http = http
        self._throttle = throttle

    async def recordings(self, isrc: str) -> list[Record]:
        answer = await self._get(f"isrc/{isrc}", inc="artist-credits+releases")
        # Saved with the key even when there are none, so the answer never looks out of date.
        return [{"releases": [], **record} for record in _records(answer, "recordings")]

    async def artist(self, mbid: str) -> Record | None:
        return await self._get(f"artist/{mbid}", inc="url-rels")

    async def area(self, area_id: str) -> Record | None:
        return await self._get(f"area/{area_id}", inc="area-rels")

    async def search(self, track: Track) -> list[Record]:
        query = f"recording:{_phrase(search_title(track.title))} AND artist:{_phrase(track.artist)}"
        answer = await self._get("recording", query=query)
        return [{SEARCHED_FOR: SEARCH_LIMIT, **raw} for raw in _records(answer, "recordings")]

    async def find_artist(self, name: str) -> list[Record]:
        return _records(await self._get("artist", query=f"artist:{_phrase(name)}"), "artists")

    async def album_groups(self, mbid: str) -> list[Record]:
        """The artist's release groups of the album and EP types, live and compilations among
        them."""
        return await self._browse("release-group", "release-groups", artist=mbid, type="album|ep")

    async def releases(self, group_id: str) -> list[Record]:
        """The group's official releases with their tracks."""
        return await self._browse(
            "release",
            "releases",
            inc="recordings",
            status="official",
            **{"release-group": group_id},
        )

    async def recording_releases(self, mbid: str) -> list[Record]:
        """The recording's official releases with their groups. A lookup of the recording
        would list only its first 25."""
        return await self._browse(
            "release", "releases", inc="release-groups", status="official", recording=mbid
        )

    async def _browse(self, entity: str, key: str, **filters: str) -> list[Record]:
        found: list[Record] = []
        while True:
            params = {
                "fmt": "json",
                "limit": str(BROWSE_LIMIT),
                "offset": str(len(found)),
                **filters,
            }
            response = await self._fetch(entity, params)
            response.raise_for_status()
            answer = json_of(response)
            page = _records(answer if isinstance(answer, dict) else None, key)
            found.extend(page)
            total = answer.get(f"{key[:-1]}-count") if isinstance(answer, dict) else None
            if not page or not isinstance(total, int) or len(found) >= total:
                return found

    async def _get(
        self, path: str, inc: str | None = None, query: str | None = None
    ) -> Record | None:
        """None when MusicBrainz doesn't know it."""
        params = {
            "fmt": "json",
            **({"inc": inc} if inc else {}),
            **({"query": query, "limit": str(SEARCH_LIMIT)} if query else {}),
        }
        response = await self._fetch(path, params)
        if response.status_code == httpx.codes.NOT_FOUND:
            return None
        response.raise_for_status()
        answer = json_of(response)
        return answer if isinstance(answer, dict) else None

    @stamina.retry(
        on=_is_busy,
        attempts=MAX_ATTEMPTS,
        wait_initial=1.0,
        wait_max=MAX_PAUSE_S,
        wait_jitter=0.0,
        timeout=None,
    )
    async def _fetch(self, path: str, params: dict[str, str]) -> httpx.Response:
        await self._throttle.wait()
        response = await self._http.get(
            f"{API}/{path}", params=params, headers=named_client_headers()
        )
        if response.status_code in _PASSING:
            LOG.info("musicbrainz_busy", extra={"path": path, "status": response.status_code})
            response.raise_for_status()
        return response


def _records(answer: Record | None, key: str) -> list[Record]:
    found = answer.get(key) if answer else None
    return [raw for raw in found if isinstance(raw, dict)] if isinstance(found, list) else []


def _phrase(text: str) -> str:
    """Quoted for MusicBrainz's search, which reads Lucene's query syntax."""
    return '"' + text.replace("\\", "\\\\").replace('"', '\\"') + '"'
