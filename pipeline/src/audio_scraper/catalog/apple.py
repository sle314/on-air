from collections.abc import Sequence

import httpx

from audio_scraper.http import request_json

LOOKUP_URL = "https://itunes.apple.com/lookup"
BATCH = 100


class AppleArtists:
    """Artist names by Apple id, from Apple's free lookup, which needs no key."""

    def __init__(self, http: httpx.AsyncClient) -> None:
        self._http = http

    async def names(self, ids: Sequence[str]) -> dict[str, str]:
        names: dict[str, str] = {}
        for start in range(0, len(ids), BATCH):
            batch = ",".join(ids[start : start + BATCH])
            answer = await request_json(self._http, "GET", LOOKUP_URL, params={"id": batch})
            names.update(
                (str(found["artistId"]), found["artistName"])
                for found in answer.get("results") or []
                if found.get("wrapperType") == "artist" and found.get("artistName")
            )
        return names
