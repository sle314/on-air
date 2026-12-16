import logging
from collections.abc import Iterable

import httpx

from audio_scraper.catalog.facts import SongFacts
from audio_scraper.catalog.musicbrainz import MusicBrainzData, MusicBrainzLookups
from audio_scraper.domain.models import Track
from audio_scraper.storage import (
    MB_AREAS,
    MB_ARTISTS,
    MB_RECORDINGS,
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
        isrcs = sorted({track.isrc for track in tracks if track.isrc})
        data = read_musicbrainz(self._store)
        if self._lookups:
            await _refresh(self._store, isrcs, self._lookups, data)
        return {isrc: facts for isrc in isrcs if (facts := data.song_facts(isrc))}


async def _refresh(
    store: JsonStore, isrcs: list[str], lookups: MusicBrainzLookups, data: MusicBrainzData
) -> None:
    """Asks about each ISRC, then about the artists credited on what it found, then about
    the areas that lead to a state for artists filed under one that's gone. A failed request
    is skipped and asked again on the next load."""
    for isrc in sorted(set(isrcs) - data.recordings.keys()):
        try:
            data.recordings[isrc] = await lookups.recordings(isrc)
        except httpx.HTTPError:
            LOG.warning(
                "musicbrainz_lookup_skipped",
                extra={"kind": "recording", "key": isrc},
                exc_info=True,
            )
            continue
        store.write(MB_RECORDINGS, data.recordings)
    credited = {
        credit.artist.id
        for isrc in isrcs
        if (recording := data.recording(isrc))
        for credit in recording.credits
    }
    for mbid in sorted(mbid for mbid in credited if _needs_asking(data, mbid)):
        try:
            data.artists[mbid] = await lookups.artist(mbid)
        except httpx.HTTPError:
            LOG.warning(
                "musicbrainz_lookup_skipped", extra={"kind": "artist", "key": mbid}, exc_info=True
            )
            continue
        store.write(MB_ARTISTS, data.artists)
    # Each round climbs one level, from a town up to the state it lies in.
    while missing := sorted({area for mbid in credited for area in data.areas_to_ask(mbid)}):
        for area_id in missing:
            try:
                data.areas[area_id] = await lookups.area(area_id)
            except httpx.HTTPError:
                LOG.warning(
                    "musicbrainz_lookup_skipped",
                    extra={"kind": "area", "key": area_id},
                    exc_info=True,
                )
                return
            store.write(MB_AREAS, data.areas)


def _needs_asking(data: MusicBrainzData, mbid: str) -> bool:
    """Not asked yet, or asked before artists were asked for their links too."""
    if mbid not in data.artists:
        return True
    raw = data.artists[mbid]
    return raw is not None and "relations" not in raw
