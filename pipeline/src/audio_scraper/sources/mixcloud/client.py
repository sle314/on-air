from collections.abc import AsyncIterator
from typing import Any
from urllib.parse import unquote

import httpx

from audio_scraper.http import request_json
from audio_scraper.sources.base import ReferenceUnavailableError

API_URL = "https://api.mixcloud.com"
GRAPHQL_URL = "https://app.mixcloud.com/graphql"
PAGE_SIZE = 100

type Json = dict[str, Any]

# The public REST API stopped returning tracklists; the website's GraphQL endpoint still does.
SECTIONS_QUERY = """
query($lookup: CloudcastLookup!) {
  cloudcastLookup(lookup: $lookup) {
    sections {
      __typename
      ... on TrackSection { startSeconds artistName songName }
    }
  }
}
"""


class MixcloudGraphQLError(ReferenceUnavailableError):
    pass


class MixcloudClient:
    def __init__(self, http: httpx.AsyncClient) -> None:
        self._http = http

    async def cloudcast(self, key: str) -> Json:
        return await request_json(self._http, "GET", f"{API_URL}{key}")

    async def user_cloudcasts(self, username: str) -> AsyncIterator[Json]:
        """Offset paging repeats an item when an upload shifts the list mid-walk, hence the
        seen set."""
        url: str | None = f"{API_URL}/{username}/cloudcasts/?limit={PAGE_SIZE}&offset=0"
        seen: set[str] = set()
        while url:
            page = await request_json(self._http, "GET", url)
            items = page.get("data") or []
            for cloudcast in items:
                key = cloudcast.get("key") if isinstance(cloudcast, dict) else None
                if key and key not in seen:
                    seen.add(key)
                    yield cloudcast
            url = (page.get("paging") or {}).get("next") if items else None

    async def sections(self, key: str) -> list[Json]:
        username, slug = unquote(key).strip("/").split("/")
        variables = {"lookup": {"username": username, "slug": slug}}
        body = {"query": SECTIONS_QUERY, "variables": variables}
        payload = await request_json(self._http, "POST", GRAPHQL_URL, json=body)
        if errors := payload.get("errors"):
            raise MixcloudGraphQLError(errors)
        lookup = (payload.get("data") or {}).get("cloudcastLookup") or {}
        return lookup.get("sections") or []
