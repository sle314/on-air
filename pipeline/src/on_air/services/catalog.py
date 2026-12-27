import logging
from collections.abc import AsyncIterator, Iterable, Mapping, Sequence
from dataclasses import replace
from functools import partial
from typing import NamedTuple, Protocol

import httpx

from on_air.catalog.band_artists import band_artists, chosen_artists
from on_air.catalog.credits import plain_title
from on_air.catalog.facts import KnownFacts, gather_facts
from on_air.catalog.overrides import ArtistOverrides
from on_air.catalog.shazam import TrackDetailsError, UnreadableDetailsError
from on_air.catalog.store import Catalog, fill_missing, read_catalog
from on_air.config import Settings
from on_air.context import fact_sources, open_catalog
from on_air.domain.models import Track
from on_air.domain.text import artist_match_key
from on_air.failures import FailureStreak
from on_air.recognition.shazam_answer import SHAZAM_KEY
from on_air.storage import (
    ARTIST_NAMES,
    PLAYS,
    SETTLED_DAMAGE,
    TRACK_DETAILS,
    Autosave,
    JsonStore,
    UnreadableArtifactError,
    run_dirs,
)

LOG = logging.getLogger(__name__)


class TrackDetails(Protocol):
    async def track(self, key: str) -> Track | None: ...


class ArtistDirectory(Protocol):
    def name_batches(
        self, ids: Sequence[str]
    ) -> AsyncIterator[tuple[Sequence[str], dict[str, str]]]: ...


class Refreshed(NamedTuple):
    catalog: Catalog
    # Nothing failed to fetch; a failed fetch is tried again on the next load.
    complete: bool


def played_tracks(settings: Settings) -> list[Track]:
    """Every song of every analysed episode, each version of one song merged."""
    tracks: dict[str, Track] = {}
    for run_dir in run_dirs(settings.runs_dir, PLAYS):
        try:
            plays = JsonStore(run_dir).read(PLAYS) or []
        except UnreadableArtifactError:
            LOG.warning("run_unreadable", extra={"path": str(run_dir)}, exc_info=True)
            continue
        for play in plays:
            known = tracks.get(play.track.key)
            tracks[play.track.key] = fill_missing(known, play.track) if known else play.track
    return list(tracks.values())


def with_band_songs(played: Iterable[Track], band_songs: Mapping[str, Track]) -> list[Track]:
    """The radio's songs, then the bands' songs no radio aired under the same artist and
    title, so every song gets its facts and cover once."""
    radio = list(played)
    aired = {_artist_and_title(track) for track in radio}
    unaired = (song for song in band_songs.values() if _artist_and_title(song) not in aired)
    return [*radio, *unaired]


def _artist_and_title(track: Track) -> tuple[str, str]:
    return artist_match_key(track.artist), plain_title(track.title)


def lacks_details(track: Track) -> bool:
    missing = None in {track.apple_artist_id, track.genre, track.cover_url}
    return track.key.startswith(SHAZAM_KEY) and missing


async def refresh_catalog(
    store: JsonStore, tracks: Iterable[Track], details: TrackDetails, artists: ArtistDirectory
) -> Refreshed:
    """Fetches what the catalog lacks; a failed fetch is skipped and tried on the next load."""
    tracks = list(tracks)
    catalog, details_complete = await _fetch_details(store, read_catalog(store), tracks, details)
    catalog, names_complete = await _fetch_artist_names(store, catalog, tracks, artists)
    return Refreshed(catalog, details_complete and names_complete)


async def _fetch_details(
    store: JsonStore, catalog: Catalog, tracks: Sequence[Track], details: TrackDetails
) -> Refreshed:
    fetched = dict(catalog.details)
    complete = True
    failures = FailureStreak()
    with Autosave(partial(store.write, TRACK_DETAILS, fetched)) as autosave:
        due = _lacking_details(tracks, fetched)
        for index, track in enumerate(due):
            try:
                found = await details.track(track.key)
            except TrackDetailsError as error:
                LOG.warning("track_details_skipped", extra={"key": track.key}, exc_info=True)
                # Asked again every load, an answer that never parses is neither outage nor gap.
                if isinstance(error, UnreadableDetailsError):
                    failures.succeeded()
                    continue
                complete = False
                if failures.failed():
                    LOG.warning("track_details_stopped", extra={"not_asked": len(due) - index - 1})
                    break
                continue
            failures.succeeded()
            # Kept even when nothing new came back, so the song is asked about once.
            fetched[track.key] = found or track
            autosave.changed()
            LOG.info("track_details_fetched", extra={"key": track.key})
    return Refreshed(replace(catalog, details=fetched), complete)


def _lacking_details(tracks: Iterable[Track], fetched: Mapping[str, Track]) -> list[Track]:
    """Each song not fetched yet that lacks details, once."""
    due: dict[str, Track] = {}
    for track in tracks:
        if track.key not in fetched and lacks_details(track):
            due.setdefault(track.key, track)
    return list(due.values())


async def _fetch_artist_names(
    store: JsonStore, catalog: Catalog, tracks: Sequence[Track], artists: ArtistDirectory
) -> Refreshed:
    """Names are saved batch by batch, so a failure costs only the batches not yet asked."""
    ids = {track.apple_artist_id for track in map(catalog.track, tracks) if track.apple_artist_id}
    unknown = sorted(ids - catalog.artist_names.keys())
    names = dict(catalog.artist_names)
    complete = True
    with Autosave(partial(store.write, ARTIST_NAMES, names)) as autosave:
        try:
            async for asked, found in artists.name_batches(unknown):
                names.update((artist, found.get(artist)) for artist in asked)
                autosave.changed()
        except httpx.HTTPError:
            left = len(set(unknown) - names.keys())
            LOG.warning("artist_names_skipped", extra={"count": left}, exc_info=True)
            complete = False
    return Refreshed(replace(catalog, artist_names=names), complete)


class CatalogFacts(NamedTuple):
    catalog: Catalog
    # None keeps the facts already loaded.
    facts: KnownFacts | None
    # Online, whether every service answered all it was asked.
    fetched_all: bool


async def catalog_and_facts(
    settings: Settings, store: JsonStore, *, offline: bool, by_hand_only: bool = False
) -> CatalogFacts:
    """The catalog and outside facts for every song aired or played live; online, what is
    missing is fetched first. No facts while saved answers are damaged and not all asked
    again: facts drawn from part of them would clear the rest from the database."""
    overrides = ArtistOverrides.load(settings.artists_file)
    bands = band_artists(settings, by_hand_only=by_hand_only)
    chosen = chosen_artists(bands.by_name, overrides.musicbrainz)
    if offline:
        catalog = overrides.applied_to(read_catalog(store))
        tracks = with_band_songs(map(catalog.track, played_tracks(settings)), bands.songs)
        sources = fact_sources(store, None, chosen)
        facts = await gather_facts(tracks, catalog.credits, sources, bands.looked_up)
        complete = False
    else:
        async with open_catalog(settings, store, chosen) as (details, artists, sources):
            played = played_tracks(settings)
            catalog, refreshed = await refresh_catalog(store, played, details, artists)
            catalog = overrides.applied_to(catalog)
            tracks = with_band_songs(map(catalog.track, played), bands.songs)
            facts = await gather_facts(tracks, catalog.credits, sources, bands.looked_up)
        complete = refreshed and sources.complete
    facts = replace(facts, countries=overrides.countries, also_in=overrides.also_in)
    catalog = replace(catalog, acts=facts.acts)
    if complete:
        _settle_damage(store)
    elif damaged := _unsettled_damage(store):
        LOG.warning("facts_kept_as_loaded", extra={"damaged": damaged})
        return CatalogFacts(catalog, None, complete)
    if bands.unnamed:
        # Facts replace what is loaded, so an unnamed band's artist would lose its loaded facts.
        LOG.warning("facts_kept_as_loaded", extra={"unnamed_bands": bands.unnamed})
        return CatalogFacts(catalog, None, complete)
    return CatalogFacts(catalog, facts, complete)


def _settle_damage(store: JsonStore) -> None:
    """Every answer once in a set-aside file has been asked for again."""
    set_aside, settled = _set_aside(store), store.read_cache(SETTLED_DAMAGE)
    if set_aside != set(settled or []) or SETTLED_DAMAGE.filename in store.damaged:
        store.write(SETTLED_DAMAGE, sorted(set_aside))


def _unsettled_damage(store: JsonStore) -> list[str]:
    """Files damaged now, and set-aside ones no complete fetch has followed since."""
    settled = set(store.read_cache(SETTLED_DAMAGE) or [])
    return sorted(store.damaged | (_set_aside(store) - settled))


def _set_aside(store: JsonStore) -> set[str]:
    # Damaged copies of the settled list itself held no answers.
    return {
        path.relative_to(store.root).as_posix()
        for path in store.root.rglob("*.damaged")
        if not path.name.startswith(SETTLED_DAMAGE.filename)
    }
