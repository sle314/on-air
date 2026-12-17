import logging
from collections.abc import Iterable, Sequence
from dataclasses import replace
from functools import partial
from typing import Protocol

import httpx

from audio_scraper.catalog.facts import KnownFacts, gather_facts
from audio_scraper.catalog.shazam import TrackDetailsError
from audio_scraper.catalog.store import Catalog, fill_missing, read_catalog
from audio_scraper.config import Settings
from audio_scraper.context import fact_sources, open_catalog
from audio_scraper.domain.models import Track
from audio_scraper.recognition.shazam_answer import SHAZAM_KEY
from audio_scraper.storage import (
    ARTIST_NAMES,
    PLAYS,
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
    async def names(self, ids: Sequence[str]) -> dict[str, str]: ...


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


def lacks_details(track: Track) -> bool:
    missing = None in {track.apple_artist_id, track.genre, track.cover_url}
    return track.key.startswith(SHAZAM_KEY) and missing


async def refresh_catalog(
    store: JsonStore, tracks: Iterable[Track], details: TrackDetails, artists: ArtistDirectory
) -> Catalog:
    """Fetches what the catalog lacks; a failed fetch is skipped and tried on the next load."""
    catalog = read_catalog(store)
    tracks = list(tracks)
    catalog = await _fetch_details(store, catalog, tracks, details)
    return await _fetch_artist_names(store, catalog, tracks, artists)


async def _fetch_details(
    store: JsonStore, catalog: Catalog, tracks: Sequence[Track], details: TrackDetails
) -> Catalog:
    fetched = dict(catalog.details)
    with Autosave(partial(store.write, TRACK_DETAILS, fetched)) as autosave:
        for track in tracks:
            if track.key in fetched or not lacks_details(track):
                continue
            try:
                found = await details.track(track.key)
            except TrackDetailsError:
                LOG.warning("track_details_skipped", extra={"key": track.key}, exc_info=True)
                continue
            # Kept even when nothing new came back, so the song is asked about once.
            fetched[track.key] = found or track
            autosave.changed()
            LOG.info("track_details_fetched", extra={"key": track.key})
    return replace(catalog, details=fetched)


async def _fetch_artist_names(
    store: JsonStore, catalog: Catalog, tracks: Sequence[Track], artists: ArtistDirectory
) -> Catalog:
    ids = {track.apple_artist_id for track in map(catalog.track, tracks) if track.apple_artist_id}
    unknown = sorted(ids - catalog.artist_names.keys())
    if not unknown:
        return catalog
    try:
        found = await artists.names(unknown)
    except httpx.HTTPError:
        LOG.warning("artist_names_skipped", extra={"count": len(unknown)}, exc_info=True)
        return catalog
    names = {**catalog.artist_names, **{artist: found.get(artist) for artist in unknown}}
    store.write(ARTIST_NAMES, names)
    return replace(catalog, artist_names=names)


async def catalog_and_facts(
    settings: Settings, store: JsonStore, *, offline: bool
) -> tuple[Catalog, KnownFacts | None]:
    """The catalog and outside facts for every played song. Offline, only what was fetched
    before, and no facts when any saved answers are damaged: facts drawn from part of them
    would clear the rest from the database. Otherwise what is missing is fetched first."""
    if offline:
        catalog = read_catalog(store)
        tracks = map(catalog.track, played_tracks(settings))
        facts = await gather_facts(tracks, catalog.credits, fact_sources(store, None))
        if store.damaged:
            LOG.warning("facts_kept_as_loaded", extra={"damaged": sorted(store.damaged)})
            return catalog, None
        return catalog, facts
    async with open_catalog(settings, store) as (details, artists, sources):
        played = played_tracks(settings)
        catalog = await refresh_catalog(store, played, details, artists)
        facts = await gather_facts(map(catalog.track, played), catalog.credits, sources)
    return catalog, facts
