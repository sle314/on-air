import html
import logging
import re
from collections.abc import Iterable, Sequence
from itertools import batched
from typing import Protocol
from urllib.parse import unquote

import httpx
from pydantic import Field, JsonValue

from audio_scraper.answers import Lenient, Record
from audio_scraper.catalog.facts import ArtistFacts, ArtistImage
from audio_scraper.http import named_client_headers, request_json
from audio_scraper.storage import (
    WIKIDATA_PORTRAITS,
    WIKIMEDIA_FILES,
    JsonStore,
    UnreadableArtifactError,
)
from audio_scraper.throttle import Throttle

LOG = logging.getLogger(__name__)

SERVICE = "wikimedia"
WIKIDATA_SPARQL = "https://query.wikidata.org/sparql"
COMMONS_API = "https://commons.wikimedia.org/w/api.php"
ITEMS_PER_QUERY = 100
FILES_PER_QUERY = 50
ITEM_ID = re.compile(r"Q[0-9]+")
THUMB_WIDTH = 400


class _Value(Lenient):
    value: str | None = None


class _Metadata(Lenient):
    artist: _Value = Field(default_factory=_Value, alias="Artist")
    licence: _Value = Field(default_factory=_Value, alias="LicenseShortName")
    licence_url: _Value = Field(default_factory=_Value, alias="LicenseUrl")


class _ImageInfo(Lenient):
    url: str
    thumburl: str | None = None
    descriptionurl: str
    extmetadata: _Metadata = Field(default_factory=_Metadata)


class _FilePage(Lenient):
    imageinfo: list[_ImageInfo] = Field(default_factory=list)


class _Renamed(Lenient):
    source: str = Field(alias="from")
    target: str = Field(alias="to")


class _Query(Lenient):
    normalized: list[_Renamed] = Field(default_factory=list)
    pages: list[Record] = Field(default_factory=list)


class _Commons(Lenient):
    query: _Query | None = None
    error: JsonValue = None


class CommonsRefusedError(httpx.HTTPError):
    """Commons answered, but with an error (rate limit, lag) instead of the files."""


class WikimediaLookups(Protocol):
    async def portraits(self, items: Sequence[str]) -> dict[str, str | None]: ...
    async def files(self, names: Sequence[str]) -> dict[str, Record | None]: ...


class Wikimedia:
    """Wikidata, for which Commons file shows each artist, and Commons, for each file's
    address, author and licence. Both are asked about many at once: one request per artist
    soon gets refused."""

    def __init__(self, http: httpx.AsyncClient, throttle: Throttle) -> None:
        self._http = http
        self._throttle = throttle

    async def portraits(self, items: Sequence[str]) -> dict[str, str | None]:
        """The photo file of each item, or None. Wikidata's "truthy" image is the preferred
        one when one is marked, and never a deprecated one."""
        safe = [item for item in items if ITEM_ID.fullmatch(item)]
        found: dict[str, str | None] = dict.fromkeys(safe)
        if not safe:
            return found
        values = " ".join(f"wd:{item}" for item in safe)
        query = f"SELECT ?item ?image WHERE {{ VALUES ?item {{ {values} }} ?item wdt:P18 ?image }}"
        answer = _Sparql.model_validate(await self._get(WIKIDATA_SPARQL, {"query": query}))
        for row in answer.results.bindings:
            item = row.item.value.rsplit("/", 1)[-1]
            name = unquote(row.image.value.rsplit("/", 1)[-1])
            if item in found:
                current = found[item]
                found[item] = name if current is None else min(current, name)
        return found

    async def files(self, names: Sequence[str]) -> dict[str, Record | None]:
        if not names:
            return {}
        raw = await self._get(
            COMMONS_API,
            {
                "action": "query",
                "titles": "|".join(f"File:{name}" for name in names),
                "prop": "imageinfo",
                "iiprop": "url|extmetadata",
                "iiurlwidth": str(THUMB_WIDTH),
                "formatversion": "2",
            },
        )
        answer = _Commons.model_validate(raw) if isinstance(raw, dict) else _Commons()
        if answer.query is None:
            # The MediaWiki API reports refusals like "ratelimited" or "maxlag" with a 200.
            self._throttle.slow_down()
            raise CommonsRefusedError(str(answer.error))
        renamed = {entry.source: entry.target for entry in answer.query.normalized}
        pages = {
            title: page
            for page in answer.query.pages
            if isinstance(title := page.get("title"), str)
        }
        found: dict[str, Record | None] = {}
        for name in names:
            title = f"File:{name}"
            page = pages.get(renamed.get(title, title))
            found[name] = page if page and "imageinfo" in page else None
        return found

    async def _get(self, url: str, params: dict[str, str]) -> JsonValue:
        return await self._throttle.paced(
            lambda: request_json(
                self._http,
                "GET",
                url,
                params={**params, "format": "json"},
                headers=named_client_headers(),
            ),
            refused=_rate_limited,
        )


class WikimediaImages:
    """Artist photos from Wikimedia Commons, found through the artist's Wikidata item.
    Answers are saved as they come; without lookups (offline) only saved ones are used."""

    def __init__(self, store: JsonStore, lookups: WikimediaLookups | None) -> None:
        self._store = store
        self._lookups = lookups

    async def artist_images(self, artists: Iterable[ArtistFacts]) -> dict[str, ArtistImage]:
        portraits, files = self._read()
        items = sorted({item for artist in artists if (item := artist.ids.get("wikidata"))})
        if self._lookups:
            await self._refresh(self._lookups, items, portraits, files)
        images = {}
        for item in items:
            name = portraits.get(item)
            image = _image(files.get(name)) if name else None
            if image:
                images[f"wikidata:{item}"] = image
        return images

    async def _refresh(
        self,
        lookups: WikimediaLookups,
        items: list[str],
        portraits: dict[str, str | None],
        files: dict[str, Record | None],
    ) -> None:
        try:
            unasked = [item for item in items if item not in portraits]
            for batch in batched(unasked, ITEMS_PER_QUERY, strict=False):
                portraits.update(await lookups.portraits(batch))
                self._store.write(WIKIDATA_PORTRAITS, portraits)
            names = sorted({name for item in items if (name := portraits.get(item))} - files.keys())
            for batch in batched(names, FILES_PER_QUERY, strict=False):
                files.update(await lookups.files(batch))
                self._store.write(WIKIMEDIA_FILES, files)
        except httpx.HTTPError:
            LOG.warning("wikimedia_lookup_skipped", exc_info=True)

    def _read(self) -> tuple[dict[str, str | None], dict[str, Record | None]]:
        """A damaged file only costs asking again."""
        try:
            portraits = self._store.read(WIKIDATA_PORTRAITS) or {}
            files = self._store.read(WIKIMEDIA_FILES) or {}
        except UnreadableArtifactError:
            LOG.warning(
                "wikimedia_unreadable", extra={"path": str(self._store.root)}, exc_info=True
            )
            return {}, {}
        return portraits, files


class _Binding(Lenient):
    value: str


class _Row(Lenient):
    item: _Binding
    image: _Binding


class _Bindings(Lenient):
    bindings: list[_Row] = Field(default_factory=list)


class _Sparql(Lenient):
    results: _Bindings = Field(default_factory=_Bindings)


def _rate_limited(error: Exception) -> bool:
    return (
        isinstance(error, httpx.HTTPStatusError)
        and error.response.status_code == httpx.codes.TOO_MANY_REQUESTS
    )


def _image(raw: Record | None) -> ArtistImage | None:
    if raw is None:
        return None
    page = _FilePage.model_validate(raw)
    if not page.imageinfo:
        return None
    info = page.imageinfo[0]
    meta = info.extmetadata
    return ArtistImage(
        url=info.thumburl or info.url,
        page_url=info.descriptionurl,
        source=SERVICE,
        author=_plain(meta.artist.value),
        licence=meta.licence.value,
        licence_url=meta.licence_url.value,
    )


def _plain(markup: str | None) -> str | None:
    """Commons gives the author as HTML, often a link to their user page."""
    if not markup:
        return None
    text = " ".join(html.unescape(re.sub(r"<[^>]+>", " ", markup)).split())
    return text or None
