import html
import logging
import re
from collections.abc import Iterable
from typing import Protocol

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
WIKIDATA_API = "https://www.wikidata.org/w/api.php"
COMMONS_API = "https://commons.wikimedia.org/w/api.php"
IMAGE_PROPERTY = "P18"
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


class WikimediaLookups(Protocol):
    async def portrait(self, item: str) -> str | None: ...
    async def file(self, name: str) -> Record | None: ...


class Wikimedia:
    """Wikidata, for which Commons file shows an artist, and Commons, for that file's
    address, author and licence."""

    def __init__(self, http: httpx.AsyncClient, throttle: Throttle) -> None:
        self._http = http
        self._throttle = throttle

    async def portrait(self, item: str) -> str | None:
        answer = await self._get(
            WIKIDATA_API,
            {"action": "wbgetclaims", "entity": item, "property": IMAGE_PROPERTY},
        )
        claims = answer.get("claims") if isinstance(answer, dict) else None
        found = claims.get(IMAGE_PROPERTY) if isinstance(claims, dict) else None
        return _best_file(found) if isinstance(found, list) else None

    async def file(self, name: str) -> Record | None:
        answer = await self._get(
            COMMONS_API,
            {
                "action": "query",
                "titles": f"File:{name}",
                "prop": "imageinfo",
                "iiprop": "url|extmetadata",
                "iiurlwidth": str(THUMB_WIDTH),
                "formatversion": "2",
            },
        )
        query = answer.get("query") if isinstance(answer, dict) else None
        pages = query.get("pages") if isinstance(query, dict) else None
        page = pages[0] if isinstance(pages, list) and pages else None
        return page if isinstance(page, dict) and "imageinfo" in page else None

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
        for item in items:
            try:
                if item not in portraits:
                    portraits[item] = await lookups.portrait(item)
                    self._store.write(WIKIDATA_PORTRAITS, portraits)
                name = portraits[item]
                if name and name not in files:
                    files[name] = await lookups.file(name)
                    self._store.write(WIKIMEDIA_FILES, files)
            except httpx.HTTPError:
                LOG.warning("wikimedia_lookup_skipped", extra={"item": item}, exc_info=True)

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


def _best_file(claims: list[JsonValue]) -> str | None:
    """The preferred photo when one is marked, else the first; never a deprecated one."""
    ranked = [
        claim for claim in claims if isinstance(claim, dict) and claim.get("rank") != "deprecated"
    ]
    ranked.sort(key=lambda claim: claim.get("rank") != "preferred")
    for claim in ranked:
        snak = claim.get("mainsnak")
        value = snak.get("datavalue") if isinstance(snak, dict) else None
        name = value.get("value") if isinstance(value, dict) else None
        if isinstance(name, str):
            return name
    return None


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
