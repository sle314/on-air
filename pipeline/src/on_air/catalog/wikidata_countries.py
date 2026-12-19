import logging
from collections.abc import Iterable, Sequence
from functools import partial
from itertools import batched

import httpx
from pydantic import ValidationError

from on_air.answers import Lenient, Record
from on_air.catalog.countries import GONE_STATES
from on_air.catalog.facts import ArtistFacts
from on_air.catalog.wikimedia import ITEMS_PER_QUERY, WikidataPlaceLookups
from on_air.storage import WIKIDATA_PLACES, Autosave, JsonStore

LOG = logging.getLogger(__name__)

# The artist's own country first, then where it began, as MusicBrainz's begin area is read.
OWN_COUNTRY = frozenset({"P495", "P27", "P17"})
WHERE_IT_BEGAN = frozenset({"P740", "P19"})


class _Place(Lenient):
    via: str
    code: str


def state_today(places: Sequence[Record]) -> str | None:
    """The one state the places name, its own country before where it began; None when
    they name several, since a wrong country is worse than none."""
    found = [_Place.model_validate(place) for place in places]
    for kind in (OWN_COUNTRY, WHERE_IT_BEGAN):
        states = {place.code for place in found if place.via in kind} - GONE_STATES
        if states:
            return states.pop() if len(states) == 1 else None
    return None


class WikidataCountries:
    """States for artists MusicBrainz places nowhere, from their Wikidata items. Answers are
    saved as they come; without lookups (offline) only saved ones are used."""

    def __init__(self, store: JsonStore, lookups: WikidataPlaceLookups | None) -> None:
        self._store = store
        self._lookups = lookups
        self.complete = True

    async def artist_countries(self, artists: Iterable[ArtistFacts]) -> dict[str, str]:
        places = self._store.read_cache(WIKIDATA_PLACES) or {}
        items = sorted(
            {
                item
                for artist in artists
                if not artist.country and (item := artist.ids.get("wikidata"))
            }
        )
        if self._lookups:
            # One that gave no state is asked again: Wikidata items are filled in, and merged
            # ones answer nothing under their old id.
            unsettled = [item for item in items if not state_today(places.get(item, []))]
            await self._refresh(self._lookups, unsettled, places)
        return {
            f"wikidata:{item}": state
            for item in items
            if (state := state_today(places.get(item, [])))
        }

    async def _refresh(
        self, lookups: WikidataPlaceLookups, unasked: list[str], places: dict[str, list[Record]]
    ) -> None:
        try:
            with Autosave(partial(self._store.write, WIKIDATA_PLACES, places)) as autosave:
                for batch in batched(unasked, ITEMS_PER_QUERY, strict=False):
                    places.update(await lookups.places(batch))
                    autosave.changed()
        except httpx.HTTPError, ValidationError:
            LOG.warning("wikidata_places_skipped", exc_info=True)
            self.complete = False
