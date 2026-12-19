import logging
from collections.abc import Awaitable, Callable, Iterable, Mapping
from functools import partial

import httpx

from on_air.catalog.credits import isrc_of
from on_air.catalog.facts import ArtistFacts, SongFacts
from on_air.catalog.musicbrainz import MusicBrainzData, MusicBrainzLookups, search_key
from on_air.domain.models import Track
from on_air.domain.text import name_key
from on_air.storage import (
    MB_AREAS,
    MB_ARTIST_SEARCHES,
    MB_ARTISTS,
    MB_PLAIN_SEARCHES,
    MB_RECORDINGS,
    MB_SEARCHES,
    Autosave,
    JsonStore,
)

LOG = logging.getLogger(__name__)

MAX_FAILURES_IN_A_ROW = 3


def read_musicbrainz(store: JsonStore, chosen: Mapping[str, str] | None = None) -> MusicBrainzData:
    """Each file is read on its own, so a damaged one costs only its own answers. chosen
    are artists picked by hand, by folded name."""
    return MusicBrainzData(
        store.read_cache(MB_RECORDINGS) or {},
        store.read_cache(MB_ARTISTS) or {},
        store.read_cache(MB_AREAS) or {},
        store.read_cache(MB_SEARCHES) or {},
        store.read_cache(MB_ARTIST_SEARCHES) or {},
        chosen or {},
        set(store.read_cache(MB_PLAIN_SEARCHES) or []),
    )


class MusicBrainzFacts:
    """Song facts from MusicBrainz. Its answers are saved as they come, so a run cut short
    keeps what it got, and without lookups (offline) only saved answers are used."""

    def __init__(
        self,
        store: JsonStore,
        lookups: MusicBrainzLookups | None,
        chosen: Mapping[str, str] | None = None,
    ) -> None:
        self._store = store
        self._lookups = lookups
        self._chosen = chosen
        self.complete = True

    async def song_facts(self, tracks: Iterable[Track]) -> dict[str, SongFacts]:
        songs = list(tracks)
        data = read_musicbrainz(self._store)
        if self._lookups and not await _refresh(self._store, songs, self._lookups, data):
            self.complete = False
        return {track.key: facts for track in songs if (facts := data.song_facts(track))}

    async def artist_facts(self, names: Iterable[str]) -> dict[str, ArtistFacts]:
        wanted = {name_key(name): name for name in names if name_key(name)}
        data = read_musicbrainz(self._store, self._chosen)
        if self._lookups and not await _refresh_names(self._store, wanted, self._lookups, data):
            self.complete = False
        return {key: facts for key, name in wanted.items() if (facts := data.artist_facts(name))}


async def _refresh_names(
    store: JsonStore, wanted: dict[str, str], lookups: MusicBrainzLookups, data: MusicBrainzData
) -> bool:
    """Names credited on songs found by ISRC need no search. False when any request failed."""
    unasked = sorted(key for key, name in wanted.items() if data.needs_name_search(name))
    asks = ((key, partial(lookups.find_artist, wanted[key])) for key in unasked)
    searched = await _ask_each(
        partial(store.write, MB_ARTIST_SEARCHES), data.artist_searches, "artist_search", asks
    )
    found = {mbid for name in wanted.values() for mbid in data.artist_ids(name)}
    return await _ask_artists(store, found, lookups, data) and searched


async def _refresh(
    store: JsonStore, tracks: list[Track], lookups: MusicBrainzLookups, data: MusicBrainzData
) -> bool:
    """Asks about each ISRC, then searches by artist and title for songs MusicBrainz doesn't
    know by one, then asks about the artists credited on what it found, then about the areas
    that lead to a state for artists filed under one that's gone. A failed request is
    skipped and asked again on the next load; False when any was."""
    isrcs = sorted(
        {isrc for track in tracks if (isrc := isrc_of(track)) and data.needs_isrc_lookup(isrc)}
    )
    asks = ((isrc, partial(lookups.recordings, isrc)) for isrc in isrcs)
    complete = await _ask_each(
        partial(store.write, MB_RECORDINGS), data.recordings, "recording", asks
    )
    searched: dict[str, Track] = {
        search_key(track): track for track in tracks if data.needs_search(track)
    }
    asks = ((key, partial(lookups.search, track)) for key, track in sorted(searched.items()))
    complete &= await _ask_each(partial(store.write, MB_SEARCHES), data.searches, "search", asks)
    if answered := {key for key in searched if key in data.searches} - data.plain_searches:
        data.plain_searches.update(answered)
        store.write(MB_PLAIN_SEARCHES, sorted(data.plain_searches))
    credited = {
        credit.artist.id
        for track in tracks
        if (recording := data.recording(track))
        for credit in recording.credits
    }
    return await _ask_artists(store, credited, lookups, data) and complete


async def _ask_artists(
    store: JsonStore, credited: set[str], lookups: MusicBrainzLookups, data: MusicBrainzData
) -> bool:
    """Asks about each artist, then about the areas that lead to its state today. False when
    any request failed."""
    mbids = sorted(mbid for mbid in credited if _needs_asking(data, mbid))
    asks = ((mbid, partial(lookups.artist, mbid)) for mbid in mbids)
    complete = await _ask_each(partial(store.write, MB_ARTISTS), data.artists, "artist", asks)
    # Each round climbs one level, from a town up to the state it lies in.
    while missing := sorted({area for mbid in credited for area in data.areas_to_ask(mbid)}):
        asks = ((area_id, partial(lookups.area, area_id)) for area_id in missing)
        if not await _ask_each(
            partial(store.write, MB_AREAS), data.areas, "area", asks, stop_at_failure=True
        ):
            # A failed area stays missing, so another round would ask for it forever.
            return False
    return complete


async def _ask_each[T](
    save: Callable[[dict[str, T]], object],
    answers: dict[str, T],
    kind: str,
    asks: Iterable[tuple[str, Callable[[], Awaitable[T]]]],
    *,
    stop_at_failure: bool = False,
) -> bool:
    """Saves the answers as they come; a failed request is logged and skipped. False when
    any failed. Several failing in a row, each after its retries, mean MusicBrainz is down:
    the rest wait for the next load rather than each spending its retries too."""
    complete = True
    failures_in_a_row = 0
    with Autosave(partial(save, answers)) as autosave:
        for key, ask in asks:
            try:
                answers[key] = await ask()
            except httpx.HTTPError:
                LOG.warning(
                    "musicbrainz_lookup_skipped", extra={"kind": kind, "key": key}, exc_info=True
                )
                failures_in_a_row += 1
                if stop_at_failure or failures_in_a_row >= MAX_FAILURES_IN_A_ROW:
                    return False
                complete = False
                continue
            failures_in_a_row = 0
            autosave.changed()
    return complete


def _needs_asking(data: MusicBrainzData, mbid: str) -> bool:
    """Not asked yet, or asked before artists were asked for their links too."""
    if mbid not in data.artists:
        return True
    raw = data.artists[mbid]
    return raw is not None and "relations" not in raw
