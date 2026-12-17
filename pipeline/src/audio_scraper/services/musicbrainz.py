import logging
from collections.abc import Awaitable, Callable, Iterable
from functools import partial

import httpx

from audio_scraper.catalog.credits import isrc_of
from audio_scraper.catalog.facts import ArtistFacts, SongFacts
from audio_scraper.catalog.musicbrainz import MusicBrainzData, MusicBrainzLookups, search_key
from audio_scraper.domain.models import Track
from audio_scraper.domain.text import name_key
from audio_scraper.storage import (
    MB_AREAS,
    MB_ARTIST_SEARCHES,
    MB_ARTISTS,
    MB_RECORDINGS,
    MB_SEARCHES,
    JsonStore,
    UnreadableArtifactError,
)

LOG = logging.getLogger(__name__)


def read_musicbrainz(store: JsonStore) -> MusicBrainzData:
    """A damaged file only costs asking again."""
    try:
        return MusicBrainzData(
            store.read(MB_RECORDINGS) or {},
            store.read(MB_ARTISTS) or {},
            store.read(MB_AREAS) or {},
            store.read(MB_SEARCHES) or {},
            store.read(MB_ARTIST_SEARCHES) or {},
        )
    except UnreadableArtifactError:
        LOG.warning("musicbrainz_unreadable", extra={"path": str(store.root)}, exc_info=True)
        return MusicBrainzData()


class MusicBrainzFacts:
    """Song facts from MusicBrainz. Its answers are saved as they come, so a run cut short
    keeps what it got, and without lookups (offline) only saved answers are used."""

    def __init__(self, store: JsonStore, lookups: MusicBrainzLookups | None) -> None:
        self._store = store
        self._lookups = lookups

    async def song_facts(self, tracks: Iterable[Track]) -> dict[str, SongFacts]:
        songs = list(tracks)
        data = read_musicbrainz(self._store)
        if self._lookups:
            await _refresh(self._store, songs, self._lookups, data)
        return {track.key: facts for track in songs if (facts := data.song_facts(track))}

    async def artist_facts(self, names: Iterable[str]) -> dict[str, ArtistFacts]:
        wanted = {name_key(name): name for name in names if name_key(name)}
        data = read_musicbrainz(self._store)
        if self._lookups:
            await _refresh_names(self._store, wanted, self._lookups, data)
        return {key: facts for key, name in wanted.items() if (facts := data.artist_facts(name))}


async def _refresh_names(
    store: JsonStore, wanted: dict[str, str], lookups: MusicBrainzLookups, data: MusicBrainzData
) -> None:
    unasked = sorted(wanted.keys() - data.artist_searches.keys())
    asks = ((key, partial(lookups.find_artist, wanted[key])) for key in unasked)
    await _ask_each(
        partial(store.write, MB_ARTIST_SEARCHES), data.artist_searches, "artist_search", asks
    )
    found = {mbid for name in wanted.values() if (mbid := data.artist_named(name))}
    await _ask_artists(store, found, lookups, data)


async def _refresh(
    store: JsonStore, tracks: list[Track], lookups: MusicBrainzLookups, data: MusicBrainzData
) -> None:
    """Asks about each ISRC, then searches by artist and title for songs MusicBrainz doesn't
    know by one, then asks about the artists credited on what it found, then about the areas
    that lead to a state for artists filed under one that's gone. A failed request is
    skipped and asked again on the next load."""
    isrcs = sorted({isrc for track in tracks if (isrc := isrc_of(track))} - data.recordings.keys())
    asks = ((isrc, partial(lookups.recordings, isrc)) for isrc in isrcs)
    await _ask_each(partial(store.write, MB_RECORDINGS), data.recordings, "recording", asks)
    searched: dict[str, Track] = {
        search_key(track): track for track in tracks if data.needs_search(track)
    }
    asks = ((key, partial(lookups.search, track)) for key, track in sorted(searched.items()))
    await _ask_each(partial(store.write, MB_SEARCHES), data.searches, "search", asks)
    credited = {
        credit.artist.id
        for track in tracks
        if (recording := data.recording(track))
        for credit in recording.credits
    }
    await _ask_artists(store, credited, lookups, data)


async def _ask_artists(
    store: JsonStore, credited: set[str], lookups: MusicBrainzLookups, data: MusicBrainzData
) -> None:
    """Asks about each artist, then about the areas that lead to its state today."""
    mbids = sorted(mbid for mbid in credited if _needs_asking(data, mbid))
    asks = ((mbid, partial(lookups.artist, mbid)) for mbid in mbids)
    await _ask_each(partial(store.write, MB_ARTISTS), data.artists, "artist", asks)
    # Each round climbs one level, from a town up to the state it lies in.
    while missing := sorted({area for mbid in credited for area in data.areas_to_ask(mbid)}):
        asks = ((area_id, partial(lookups.area, area_id)) for area_id in missing)
        if not await _ask_each(
            partial(store.write, MB_AREAS), data.areas, "area", asks, stop_at_failure=True
        ):
            # A failed area stays missing, so another round would ask for it forever.
            return


async def _ask_each[T](
    save: Callable[[dict[str, T]], object],
    answers: dict[str, T],
    kind: str,
    asks: Iterable[tuple[str, Callable[[], Awaitable[T]]]],
    *,
    stop_at_failure: bool = False,
) -> bool:
    """Saves each answer as it comes; a failed request is logged and skipped. False when
    any failed."""
    complete = True
    for key, ask in asks:
        try:
            answers[key] = await ask()
        except httpx.HTTPError:
            LOG.warning(
                "musicbrainz_lookup_skipped", extra={"kind": kind, "key": key}, exc_info=True
            )
            if stop_at_failure:
                return False
            complete = False
            continue
        save(answers)
    return complete


def _needs_asking(data: MusicBrainzData, mbid: str) -> bool:
    """Not asked yet, or asked before artists were asked for their links too."""
    if mbid not in data.artists:
        return True
    raw = data.artists[mbid]
    return raw is not None and "relations" not in raw
