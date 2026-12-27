"""Artists' press photos from Deezer, found by the Deezer id Wikidata gives each artist, so no
name is ever guessed at."""

import logging
from collections.abc import Iterable, Sequence
from functools import partial
from typing import Protocol

import httpx
from pydantic import ValidationError

from on_air.answers import Lenient, Record, as_record
from on_air.catalog.facts import ArtistFacts, ArtistImage
from on_air.catalog.wikimedia import ITEMS_PER_QUERY, WikidataDeezerLookups, ask_in_batches
from on_air.http import named_client_headers, paced_request_json
from on_air.storage import DEEZER_ARTISTS, WIKIDATA_DEEZER, Autosave, JsonStore
from on_air.throttle import Throttle

LOG = logging.getLogger(__name__)

SERVICE = "deezer"
API = "https://api.deezer.com"
# Deezer allows 50 requests in 5 seconds; this stays well under.
INTERVAL_S = 0.2
# Deezer answers an unknown artist with a 200 and this code.
NO_DATA = 800
# An artist with no photo gets Deezer's grey placeholder, whose address has no picture id.
PLACEHOLDER = "/images/artist//"


class DeezerRefusedError(httpx.HTTPError):
    """Deezer answered, but with an error (its quota, say) instead of the artist."""


class DeezerLookups(Protocol):
    async def artist(self, deezer_id: str) -> Record | None: ...


class Deezer:
    def __init__(self, http: httpx.AsyncClient, throttle: Throttle) -> None:
        self._http = http
        self._throttle = throttle

    async def artist(self, deezer_id: str) -> Record | None:
        """The artist's record, or None when Deezer has no such artist."""
        if not deezer_id.isdigit():
            return None
        raw = as_record(
            await paced_request_json(
                self._throttle,
                self._http,
                "GET",
                f"{API}/artist/{deezer_id}",
                headers=named_client_headers(),
            )
        )
        error = raw.get("error")
        if error is None:
            return raw
        if isinstance(error, dict) and error.get("code") == NO_DATA:
            return None
        self._throttle.slow_down()
        raise DeezerRefusedError(str(error))


class _Artist(Lenient):
    link: str
    picture_xl: str | None = None


class DeezerImages:
    """Each artist's Deezer photo, by its Wikidata item. Answers are saved as they come;
    without lookups (offline) only saved ones are used."""

    def __init__(
        self,
        store: JsonStore,
        items: WikidataDeezerLookups | None,
        deezer: DeezerLookups | None,
    ) -> None:
        self._store = store
        self._items = items
        self._deezer = deezer
        self.complete = True

    async def artist_images(self, artists: Iterable[ArtistFacts]) -> dict[str, ArtistImage]:
        ids = self._store.read_cache(WIKIDATA_DEEZER) or {}
        found = self._store.read_cache(DEEZER_ARTISTS) or {}
        items = sorted({item for artist in artists if (item := artist.ids.get("wikidata"))})
        if self._items and self._deezer:
            await self._refresh(self._items, self._deezer, items, ids, found)
        images = {}
        for item in items:
            deezer_id = ids.get(item)
            image = _image(found.get(deezer_id)) if deezer_id else None
            if image:
                images[f"wikidata:{item}"] = image
        return images

    async def _refresh(
        self,
        lookups: WikidataDeezerLookups,
        deezer: DeezerLookups,
        items: Sequence[str],
        ids: dict[str, str | None],
        found: dict[str, Record | None],
    ) -> None:
        try:
            unasked = [item for item in items if item not in ids]
            save_ids = partial(self._store.write, WIKIDATA_DEEZER)
            await ask_in_batches(ids, unasked, ITEMS_PER_QUERY, lookups.deezer_ids, save_ids)
            wanted = sorted({one for item in items if (one := ids.get(item))} - found.keys())
            with Autosave(partial(self._store.write, DEEZER_ARTISTS, found)) as autosave:
                for deezer_id in wanted:
                    found[deezer_id] = await deezer.artist(deezer_id)
                    autosave.changed()
        except httpx.HTTPError, ValidationError:
            LOG.warning("deezer_lookup_skipped", exc_info=True)
            self.complete = False


def _image(raw: Record | None) -> ArtistImage | None:
    if raw is None:
        return None
    try:
        artist = _Artist.model_validate(raw)
    except ValidationError:
        LOG.warning("deezer_artist_unreadable", exc_info=True)
        return None
    picture = artist.picture_xl
    if not picture or PLACEHOLDER in picture:
        return None
    return ArtistImage(url=picture, page_url=artist.link, source=SERVICE)
