from collections.abc import AsyncIterator
from urllib.parse import unquote

import httpx
from pydantic import Field, JsonValue

from audio_scraper.answers import Lenient, Record, as_record
from audio_scraper.http import request_json
from audio_scraper.sources.base import ReferenceUnavailableError

API_URL = "https://api.mixcloud.com"
GRAPHQL_URL = "https://app.mixcloud.com/graphql"
PAGE_SIZE = 100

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


class _Paging(Lenient):
    next: str | None = None


class _Page(Lenient):
    data: list[JsonValue] | None = None
    paging: _Paging | None = None


class _Lookup(Lenient):
    sections: list[Record] | None = None


class _LookupData(Lenient):
    lookup: _Lookup | None = Field(None, alias="cloudcastLookup")


class _GraphQL(Lenient):
    errors: JsonValue = None
    data: _LookupData | None = None


class MixcloudGraphQLError(ReferenceUnavailableError):
    pass


class MixcloudClient:
    def __init__(self, http: httpx.AsyncClient) -> None:
        self._http = http

    async def cloudcast(self, key: str) -> Record:
        return as_record(await request_json(self._http, "GET", f"{API_URL}{key}"))

    async def user_cloudcasts(self, username: str) -> AsyncIterator[Record]:
        """Offset paging repeats an item when an upload shifts the list mid-walk, hence the
        seen set."""
        url: str | None = f"{API_URL}/{username}/cloudcasts/?limit={PAGE_SIZE}&offset=0"
        seen: set[JsonValue] = set()
        while url:
            page = _Page.model_validate(await request_json(self._http, "GET", url))
            items = page.data or []
            for cloudcast in items:
                key = cloudcast.get("key") if isinstance(cloudcast, dict) else None
                if isinstance(cloudcast, dict) and key and key not in seen:
                    seen.add(key)
                    yield cloudcast
            url = page.paging.next if items and page.paging else None

    async def sections(self, key: str) -> list[Record]:
        username, slug = unquote(key).strip("/").split("/")
        variables: Record = {"lookup": {"username": username, "slug": slug}}
        body: Record = {"query": SECTIONS_QUERY, "variables": variables}
        payload = _GraphQL.model_validate(
            await request_json(self._http, "POST", GRAPHQL_URL, json=body)
        )
        if payload.errors:
            raise MixcloudGraphQLError(payload.errors)
        lookup = payload.data.lookup if payload.data else None
        return (lookup.sections if lookup else None) or []
