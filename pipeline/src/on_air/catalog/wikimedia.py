import html
import logging
import re
from collections.abc import Awaitable, Callable, Iterable, Mapping, Sequence
from functools import partial
from itertools import batched
from typing import Literal, Protocol
from urllib.parse import unquote

import httpx
from pydantic import Field, JsonValue, ValidationError

from on_air.answers import Lenient, Record
from on_air.catalog.facts import ArtistFacts, ArtistImage
from on_air.http import named_client_headers, paced_request_json
from on_air.storage import (
    WIKIDATA_LOGOS,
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
    async def logos(self, items: Sequence[str]) -> dict[str, str | None]: ...
    async def files(self, names: Sequence[str]) -> dict[str, Record | None]: ...


class WikidataDeezerLookups(Protocol):
    async def deezer_ids(self, items: Sequence[str]) -> dict[str, str | None]: ...


class WikidataPlaceLookups(Protocol):
    async def places(self, items: Sequence[str]) -> dict[str, list[Record]]: ...


class WikidataDiscogsLookups(Protocol):
    async def items_of_discogs(self, discogs_ids: Sequence[str]) -> dict[str, str | None]: ...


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
        return await self._files_of(items, "P18")

    async def logos(self, items: Sequence[str]) -> dict[str, str | None]:
        """The logo file of each item on Commons, or None: only free logos are kept there."""
        return await self._files_of(items, "P154")

    async def deezer_ids(self, items: Sequence[str]) -> dict[str, str | None]:
        """Each item's Deezer artist id, or None when it has none or several."""
        safe, rows = await self._about_items(items, "?value", "?item wdt:P2722 ?value", _ValueRow)
        ids: dict[str, set[str]] = {item: set() for item in safe}
        for item, row in rows:
            ids[item].add(row.value.value)
        return {item: next(iter(one)) if len(one) == 1 else None for item, one in ids.items()}

    async def _files_of(self, items: Sequence[str], prop: str) -> dict[str, str | None]:
        """One Commons file per item from an image property, the same one every time."""
        safe, rows = await self._about_items(items, "?value", f"?item wdt:{prop} ?value", _ValueRow)
        found: dict[str, str | None] = dict.fromkeys(safe)
        for item, row in rows:
            name = unquote(_last_part(row.value.value))
            current = found[item]
            found[item] = name if current is None else min(current, name)
        return found

    async def places(self, items: Sequence[str]) -> dict[str, list[Record]]:
        """The states that exist today each item names, as {"via": property, "code": ISO
        3166 code}: its own country (P495 origin, P27 citizenship, P17 country), and the state
        of where it began (P740 where a group formed, P19 where a person was born)."""
        where = (
            "{ VALUES ?via { wdt:P495 wdt:P27 wdt:P17 } ?item ?via ?state }"
            " UNION { VALUES ?via { wdt:P740 wdt:P19 } ?item ?via ?place . ?place wdt:P17 ?state }"
            " ?state wdt:P297 ?code . FILTER NOT EXISTS { ?state wdt:P576 ?ended }"
        )
        safe, rows = await self._about_items(items, "?via ?code", where, _PlaceRow)
        found: dict[str, list[Record]] = {item: [] for item in safe}
        for item, row in rows:
            place: Record = {"via": _last_part(row.via.value), "code": row.code.value}
            if place not in found[item]:
                found[item].append(place)
        # In one order, so the saved answers change only when Wikidata's do.
        return {item: sorted(rows, key=str) for item, rows in found.items()}

    async def items_of_discogs(self, discogs_ids: Sequence[str]) -> dict[str, str | None]:
        """The Wikidata item of each Discogs artist (P1953), or None when it has none or
        several. Only ids that are numbers are put into the query."""
        safe = [found for found in discogs_ids if found.isdigit()]
        if not safe:
            return {}
        values = " ".join(f'"{found}"' for found in safe)
        where = f"VALUES ?discogs {{ {values} }} ?item wdt:P1953 ?discogs"
        query = f"SELECT ?item ?discogs WHERE {{ {where} }}"
        raw = await self._get(WIKIDATA_SPARQL, {"query": query})
        items: dict[str, set[str]] = {found: set() for found in safe}
        for row in map(_DiscogsRow.model_validate, _Sparql.model_validate(raw).results.bindings):
            if row.discogs.value in items:
                items[row.discogs.value].add(_last_part(row.item.value))
        return {found: next(iter(one)) if len(one) == 1 else None for found, one in items.items()}

    async def _about_items[Row: _ItemRow](
        self, items: Sequence[str], select: str, where: str, row: type[Row]
    ) -> tuple[list[str], list[tuple[str, Row]]]:
        """Asks Wikidata about the items that are well-formed ids, which are never put into
        the query otherwise; the rows come back with their item's id, only for those items."""
        safe = [item for item in items if ITEM_ID.fullmatch(item)]
        if not safe:
            return safe, []
        values = " ".join(f"wd:{item}" for item in safe)
        query = f"SELECT ?item {select} WHERE {{ VALUES ?item {{ {values} }} {where} }}"
        raw = await self._get(WIKIDATA_SPARQL, {"query": query})
        bindings = _Sparql.model_validate(raw).results.bindings
        rows = [
            (_last_part(found.item.value), found) for found in map(row.model_validate, bindings)
        ]
        return safe, [(item, found) for item, found in rows if item in safe]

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
    """Artist pictures from Wikimedia Commons, found through the artist's Wikidata item: its
    logo when Commons has one, else its photo. Answers are saved as they come; without lookups
    (offline) only saved ones are used."""

    def __init__(self, store: JsonStore, lookups: WikimediaLookups | None) -> None:
        self._store = store
        self._lookups = lookups
        self.complete = True

    async def artist_images(self, artists: Iterable[ArtistFacts]) -> dict[str, ArtistImage]:
        portraits, logos, files = self._read()
        items = sorted({item for artist in artists if (item := artist.ids.get("wikidata"))})
        if self._lookups:
            await self._refresh(self._lookups, items, portraits, logos, files)
        images = {}
        for item in items:
            logo = logos.get(item)
            portrait = portraits.get(item)
            image = (_image(files.get(logo), "logo") if logo else None) or (
                _image(files.get(portrait), "photo") if portrait else None
            )
            if image:
                images[f"wikidata:{item}"] = image
        return images

    async def _refresh(
        self,
        lookups: WikimediaLookups,
        items: list[str],
        portraits: dict[str, str | None],
        logos: dict[str, str | None],
        files: dict[str, Record | None],
    ) -> None:
        try:
            for found, ask, artifact in (
                (portraits, lookups.portraits, WIKIDATA_PORTRAITS),
                (logos, lookups.logos, WIKIDATA_LOGOS),
            ):
                unasked = [item for item in items if item not in found]
                save = partial(self._store.write, artifact)
                await ask_in_batches(found, unasked, ITEMS_PER_QUERY, ask, save)
            wanted = {name for item in items for name in (portraits.get(item), logos.get(item))}
            names = sorted({name for name in wanted if name} - files.keys())
            save_files = partial(self._store.write, WIKIMEDIA_FILES)
            await ask_in_batches(files, names, FILES_PER_QUERY, lookups.files, save_files)
        except httpx.HTTPError, ValidationError:
            LOG.warning("wikimedia_lookup_skipped", exc_info=True)
            self.complete = False

    def _read(
        self,
    ) -> tuple[dict[str, str | None], dict[str, str | None], dict[str, Record | None]]:
        """Each file is read on its own, so a damaged one costs only its own answers."""
        files = self._store.read_cache(WIKIMEDIA_FILES) or {}
        portraits = self._store.read_cache(WIKIDATA_PORTRAITS) or {}
        return portraits, self._store.read_cache(WIKIDATA_LOGOS) or {}, _readable(files)


async def ask_in_batches[V](
    answers: dict[str, V],
    keys: Sequence[str],
    size: int,
    ask: Callable[[Sequence[str]], Awaitable[Mapping[str, V]]],
    save: Callable[[dict[str, V]], object],
) -> None:
    """Asks about the keys a batch at a time, saving the answers as they come, so a request
    that fails costs only its own batch."""
    with Autosave(partial(save, answers)) as autosave:
        for batch in batched(keys, size, strict=False):
            answers.update(await ask(batch))
            autosave.changed()


class _Binding(Lenient):
    value: str


class _ItemRow(Lenient):
    item: _Binding


class _ValueRow(_ItemRow):
    value: _Binding


class _DiscogsRow(_ItemRow):
    discogs: _Binding


class _PlaceRow(_ItemRow):
    via: _Binding
    code: _Binding


class _Bindings(Lenient):
    bindings: list[Record] = Field(default_factory=list)


class _Sparql(Lenient):
    results: _Bindings = Field(default_factory=_Bindings)


def _last_part(uri: str) -> str:
    """An entity's or property's id from its address: ".../entity/Q1" is "Q1"."""
    return uri.rsplit("/", 1)[-1]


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


def _image(raw: Record | None, kind: Literal["photo", "logo"]) -> ArtistImage | None:
    if raw is None:
        return None
    page = _FilePage.model_validate(raw)
    if not page.imageinfo:
        return None
    info = page.imageinfo[0]
    meta = info.extmetadata
    return ArtistImage(
        url=info.thumburl or info.url,
        kind=kind,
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
