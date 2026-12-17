from collections.abc import AsyncIterator, Sequence
from itertools import batched

import httpx
from pydantic import Field

from audio_scraper.answers import Lenient
from audio_scraper.http import paced_request_json
from audio_scraper.throttle import Throttle

LOOKUP_URL = "https://itunes.apple.com/lookup"
BATCH = 100


class _Found(Lenient):
    wrapper_type: str | None = Field(None, alias="wrapperType")
    artist_id: int | str | None = Field(None, alias="artistId")
    artist_name: str | None = Field(None, alias="artistName")


class _Lookup(Lenient):
    results: list[_Found] | None = None


class AppleArtists:
    """Artist names by Apple id, from Apple's free lookup, which needs no key."""

    def __init__(self, http: httpx.AsyncClient, throttle: Throttle) -> None:
        self._http = http
        self._throttle = throttle

    async def name_batches(
        self, ids: Sequence[str]
    ) -> AsyncIterator[tuple[Sequence[str], dict[str, str]]]:
        """Each batch of ids asked, with the names found for them, as each answer comes."""
        for batch in batched(ids, BATCH, strict=False):
            answer = await paced_request_json(
                self._throttle, self._http, "GET", LOOKUP_URL, params={"id": ",".join(batch)}
            )
            yield (
                batch,
                {
                    str(found.artist_id): found.artist_name
                    for found in _Lookup.model_validate(answer).results or []
                    if found.wrapper_type == "artist" and found.artist_name and found.artist_id
                },
            )
