import html
import logging
import re
from collections.abc import Iterable, Sequence
from functools import partial
from itertools import batched
from typing import Protocol
from urllib.parse import unquote

import httpx
from pydantic import Field, JsonValue, ValidationError

from on_air.answers import Lenient, Record
from on_air.catalog.facts import ArtistFacts, ArtistImage
from on_air.http import named_client_headers, paced_request_json
from on_air.storage import (
    WIKIDATA_PORTRAITS,
    WIKIMEDIA_FILES,
    Autosave,
    JsonStore,
)
from on_air.throttle import Throttle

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


class WikidataPlaceLookups(Protocol):
    async def places(self, items: Sequence[str]) -> dict[str, list[Record]]: ...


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

    async def places(self, items: Sequence[str]) -> dict[str, list[Record]]:
        """The states that exist today each item names, as {"via": property, "code": ISO
        3166 code}: its own country (P495 origin, P27 citizenship, P17 country), and the state
        of where it began (P740 where a group formed, P19 where a person was born)."""
        safe = [item for item in items if ITEM_ID.fullmatch(item)]
        found: dict[str, list[Record]] = {item: [] for item in safe}
        if not safe:
            return found
        values = " ".join(f"wd:{item}" for item in safe)
        query = (
            f"SELECT ?item ?via ?code WHERE {{ VALUES ?item {{ {values} }}"
            " { VALUES ?via { wdt:P495 wdt:P27 wdt:P17 } ?item ?via ?state }"
            " UNION { VALUES ?via { wdt:P740 wdt:P19 } ?item ?via ?place . ?place wdt:P17 ?state }"
            " ?state wdt:P297 ?code . FILTER NOT EXISTS { ?state wdt:P576 ?ended } }"
        )
        answer = _PlaceSparql.model_validate(await self._get(WIKIDATA_SPARQL, {"query": query}))
        for row in answer.results.bindings:
            item = row.item.value.rsplit("/", 1)[-1]
            place: Record = {"via": row.via.value.rsplit("/", 1)[-1], "code": row.code.value}
            if item in found and place not in found[item]:
                found[item].append(place)
        # In one order, so the saved answers change only when Wikidata's do.
        return {item: sorted(rows, key=str) for item, rows in found.items()}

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
        return await paced_request_json(
            self._throttle,
            self._http,
            "GET",
            url,
            params={**params, "format": "json"},
            headers=named_client_headers(),
        )


class WikimediaImages:
    """Artist photos from Wikimedia Commons, found through the artist's Wikidata item.
    Answers are saved as they come; without lookups (offline) only saved ones are used."""

    def __init__(self, store: JsonStore, lookups: WikimediaLookups | None) -> None:
        self._store = store
        self._lookups = lookups
        self.complete = True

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
            with Autosave(partial(self._store.write, WIKIDATA_PORTRAITS, portraits)) as autosave:
                for batch in batched(unasked, ITEMS_PER_QUERY, strict=False):
                    portraits.update(await lookups.portraits(batch))
                    autosave.changed()
            names = sorted({name for item in items if (name := portraits.get(item))} - files.keys())
            with Autosave(partial(self._store.write, WIKIMEDIA_FILES, files)) as autosave:
                for batch in batched(names, FILES_PER_QUERY, strict=False):
                    files.update(await lookups.files(batch))
                    autosave.changed()
        except httpx.HTTPError, ValidationError:
            LOG.warning("wikimedia_lookup_skipped", exc_info=True)
            self.complete = False

    def _read(self) -> tuple[dict[str, str | None], dict[str, Record | None]]:
        """Each file is read on its own, so a damaged one costs only its own answers."""
        files = self._store.read_cache(WIKIMEDIA_FILES) or {}
        return self._store.read_cache(WIKIDATA_PORTRAITS) or {}, _readable(files)


class _Binding(Lenient):
    value: str


class _Row(Lenient):
    item: _Binding
    image: _Binding


class _Bindings(Lenient):
    bindings: list[_Row] = Field(default_factory=list)


class _Sparql(Lenient):
    results: _Bindings = Field(default_factory=_Bindings)


class _PlaceRow(Lenient):
    item: _Binding
    via: _Binding
    code: _Binding


class _PlaceBindings(Lenient):
    bindings: list[_PlaceRow] = Field(default_factory=list)


class _PlaceSparql(Lenient):
    results: _PlaceBindings = Field(default_factory=_PlaceBindings)


def _readable(files: dict[str, Record | None]) -> dict[str, Record | None]:
    """Saved pages without what a photo needs are left out, so they are asked for again."""
    kept: dict[str, Record | None] = {}
    for name, raw in files.items():
        try:
            if raw is not None:
                _FilePage.model_validate(raw)
        except ValidationError:
            LOG.warning("wikimedia_file_unreadable", extra={"file": name}, exc_info=True)
            continue
        kept[name] = raw
    return kept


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
