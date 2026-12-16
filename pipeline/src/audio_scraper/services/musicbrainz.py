import logging
from collections.abc import Iterable

import httpx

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


async def refresh_musicbrainz(
    store: JsonStore, tracks: Iterable[Track], lookups: MusicBrainzLookups
) -> MusicBrainzData:
    """Asks about each song's ISRC, then about the artists credited on what it found, then
    about the areas that lead to a state for artists filed under one that's gone. Each answer
    is saved as it comes, so a run cut short keeps what it got; a failed request is skipped
    and asked again on the next load."""
    data = read_musicbrainz(store)
    for isrc in sorted({track.isrc for track in tracks if track.isrc} - data.recordings.keys()):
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
        for isrc in data.recordings
        if (recording := data.recording(isrc))
        for credit in recording.credits
    }
    for mbid in sorted(credited - data.artists.keys()):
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
                return data
            store.write(MB_AREAS, data.areas)
    return data
