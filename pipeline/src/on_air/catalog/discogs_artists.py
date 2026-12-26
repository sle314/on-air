import logging
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from functools import partial

import httpx
from pydantic import ValidationError

from on_air.answers import Record
from on_air.catalog.discogs import DiscogsLookups, artist_id
from on_air.catalog.wikimedia import ITEMS_PER_QUERY, WikidataDiscogsLookups, ask_in_batches
from on_air.domain.text import name_key
from on_air.failures import FailureStreak
from on_air.storage import DISCOGS_ITEMS, DISCOGS_RELEASES, DISCOGS_SEARCHES, Autosave, JsonStore

LOG = logging.getLogger(__name__)

# Each song costs a search and a request per release found, so only a few are tried.
SONGS_TRIED = 2


@dataclass(frozen=True)
class DiscogsAnswers:
    # Release ids found for an artist and song, by "folded artist|folded title".
    searches: dict[str, list[int]]
    # The artists each release credits; None for one that's gone.
    releases: dict[str, list[Record] | None]
    # The Wikidata item of each Discogs artist, or None.
    items: dict[str, str | None]

    def discogs_id(self, name: str, titles: Sequence[str]) -> int | None:
        """The Discogs artist a release with one of their songs credits under their name."""
        for title in titles:
            credited = [
                credit
                for release in self.searches.get(_search_key(name, title), [])
                for credit in self.releases.get(str(release)) or []
            ]
            if (found := artist_id(name, credited)) is not None:
                return found
        return None


class DiscogsArtists:
    """Wikidata items for artists no other source identifies, found through Discogs: a
    release with one of their songs names their Discogs artist, which Wikidata links to its
    item. Nothing Discogs writes is kept beyond who is credited where. Answers are saved as
    they come; without lookups (offline, or no token) only saved ones are used."""

    def __init__(
        self,
        store: JsonStore,
        discogs: DiscogsLookups | None,
        wikidata: WikidataDiscogsLookups | None,
    ) -> None:
        self._store = store
        self._discogs = discogs
        self._wikidata = wikidata
        self.complete = True

    async def artist_items(self, songs: Mapping[str, Sequence[str]]) -> dict[str, str]:
        """The Wikidata item of each artist found, by folded name; songs are each artist's
        song titles, by name."""
        answers = DiscogsAnswers(
            self._store.read_cache(DISCOGS_SEARCHES) or {},
            self._store.read_cache(DISCOGS_RELEASES) or {},
            self._store.read_cache(DISCOGS_ITEMS) or {},
        )
        tried = {name: sorted(titles)[:SONGS_TRIED] for name, titles in songs.items()}
        if self._discogs and not await self._ask_discogs(self._discogs, tried, answers):
            self.complete = False
        found = {
            name: str(discogs_id)
            for name, titles in tried.items()
            if (discogs_id := answers.discogs_id(name, titles)) is not None
        }
        if self._wikidata:
            unasked = sorted({one for one in found.values() if one not in answers.items})
            await self._ask_wikidata(self._wikidata, unasked, answers)
        return {
            name_key(name): item for name, one in found.items() if (item := answers.items.get(one))
        }

    async def _ask_discogs(
        self, lookups: DiscogsLookups, tried: dict[str, list[str]], answers: DiscogsAnswers
    ) -> bool:
        """False when any request failed; stops once Discogs keeps failing."""
        failures = FailureStreak()
        complete = True
        save = partial(self._save, answers)
        with Autosave(save) as autosave:
            for name, titles in sorted(tried.items()):
                if answers.discogs_id(name, titles) is not None:
                    continue
                try:
                    await _ask_about(lookups, name, titles, answers)
                except httpx.HTTPError, ValidationError:
                    LOG.warning("discogs_lookup_skipped", extra={"artist": name}, exc_info=True)
                    complete = False
                    if failures.failed():
                        return False
                    continue
                failures.succeeded()
                autosave.changed()
        return complete

    async def _ask_wikidata(
        self, lookups: WikidataDiscogsLookups, unasked: list[str], answers: DiscogsAnswers
    ) -> None:
        try:
            save = partial(self._store.write, DISCOGS_ITEMS)
            await ask_in_batches(
                answers.items, unasked, ITEMS_PER_QUERY, lookups.items_of_discogs, save
            )
        except httpx.HTTPError, ValidationError:
            LOG.warning("discogs_wikidata_items_skipped", exc_info=True)
            self.complete = False

    def _save(self, answers: DiscogsAnswers) -> None:
        self._store.write(DISCOGS_SEARCHES, answers.searches)
        self._store.write(DISCOGS_RELEASES, answers.releases)


async def _ask_about(
    lookups: DiscogsLookups, name: str, titles: list[str], answers: DiscogsAnswers
) -> None:
    for title in titles:
        key = _search_key(name, title)
        if key not in answers.searches:
            answers.searches[key] = await lookups.releases(name, title)
        for release in answers.searches[key]:
            if str(release) not in answers.releases:
                answers.releases[str(release)] = await lookups.release_artists(release)
        if answers.discogs_id(name, [title]) is not None:
            return


def _search_key(name: str, title: str) -> str:
    return f"{name_key(name)}|{name_key(title)}"
