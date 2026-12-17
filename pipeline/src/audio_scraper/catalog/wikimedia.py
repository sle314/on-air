import html
import logging
import re
from collections.abc import Iterable, Sequence
from typing import Protocol
from urllib.parse import unquote

import httpx
from pydantic import BaseModel, ConfigDict, Field, JsonValue

from audio_scraper.catalog.facts import ArtistFacts, ArtistImage
from audio_scraper.http import NAMED_USER_AGENT, request_json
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

type Record = dict[str, JsonValue]


class _Parsed(BaseModel):
    model_config = ConfigDict(extra="ignore", populate_by_name=True)


class _Value(_Parsed):
    value: str | None = None


class _Metadata(_Parsed):
    artist: _Value = Field(default_factory=_Value, alias="Artist")
    licence: _Value = Field(default_factory=_Value, alias="LicenseShortName")
    licence_url: _Value = Field(default_factory=_Value, alias="LicenseUrl")


class _ImageInfo(_Parsed):
    url: str
    thumburl: str | None = None
    descriptionurl: str
    extmetadata: _Metadata = Field(default_factory=_Metadata)


class _FilePage(_Parsed):
    imageinfo: list[_ImageInfo] = Field(default_factory=list)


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
        answer = await self._get(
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
        query = answer.get("query") if isinstance(answer, dict) else None
        if not isinstance(query, dict):
            # The MediaWiki API reports refusals like "ratelimited" or "maxlag" with a 200.
            self._throttle.slow_down()
            error = answer.get("error") if isinstance(answer, dict) else None
            raise CommonsRefusedError(str(error))
        renamed = {
            entry["from"]: entry["to"]
            for entry in _list(query.get("normalized"))
            if isinstance(entry, dict)
            and isinstance(entry.get("from"), str)
            and isinstance(entry.get("to"), str)
        }
        pages = {
            page["title"]: page
            for page in _list(query.get("pages"))
            if isinstance(page, dict) and isinstance(page.get("title"), str)
        }
        found: dict[str, Record | None] = {}
        for name in names:
            title = f"File:{name}"
            page = pages.get(str(renamed.get(title, title)))
            found[name] = page if page and "imageinfo" in page else None
        return found

    async def _get(self, url: str, params: dict[str, str]) -> JsonValue:
        await self._throttle.wait()
        try:
            answer = await request_json(
                self._http,
                "GET",
                url,
                params={**params, "format": "json"},
                headers={"User-Agent": NAMED_USER_AGENT},
            )
        except httpx.HTTPStatusError as error:
            if error.response.status_code == httpx.codes.TOO_MANY_REQUESTS:
                self._throttle.slow_down()
            raise
        self._throttle.recover()
        return answer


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
            for batch in _batches(
                [item for item in items if item not in portraits], ITEMS_PER_QUERY
            ):
                portraits.update(await lookups.portraits(batch))
                self._store.write(WIKIDATA_PORTRAITS, portraits)
            names = sorted({name for item in items if (name := portraits.get(item))} - files.keys())
            for batch in _batches(names, FILES_PER_QUERY):
                files.update(await lookups.files(batch))
                self._store.write(WIKIMEDIA_FILES, files)
        except httpx.HTTPError:
            LOG.warning("wikimedia_lookup_skipped", exc_info=True)

    def _read(self) -> tuple[dict[str, str | None], dict[str, Record | None]]:
        """A damaged file only costs asking again."""
        try:
            return self._store.read(WIKIDATA_PORTRAITS) or {}, self._store.read(
                WIKIMEDIA_FILES
            ) or {}
        except UnreadableArtifactError:
            LOG.warning(
                "wikimedia_unreadable", extra={"path": str(self._store.root)}, exc_info=True
            )
            return {}, {}


class _Binding(_Parsed):
    value: str


class _Row(_Parsed):
    item: _Binding
    image: _Binding


class _Bindings(_Parsed):
    bindings: list[_Row] = Field(default_factory=list)


class _Sparql(_Parsed):
    results: _Bindings = Field(default_factory=_Bindings)


def _list(value: JsonValue) -> list[JsonValue]:
    return value if isinstance(value, list) else []


def _batches[T](values: list[T], size: int) -> list[list[T]]:
    return [values[start : start + size] for start in range(0, len(values), size)]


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
