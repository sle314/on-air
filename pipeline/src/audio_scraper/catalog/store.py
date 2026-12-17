from collections.abc import Mapping
from dataclasses import dataclass, field

from audio_scraper.catalog.credits import Credit, credited
from audio_scraper.domain.models import Track
from audio_scraper.storage import ARTIST_NAMES, TRACK_DETAILS, JsonStore


@dataclass(frozen=True)
class Catalog:
    """Song details fetched again for songs first saved without them, and artist names by
    Apple id: kept on disk, so each is fetched once."""

    details: Mapping[str, Track] = field(default_factory=dict)
    artist_names: Mapping[str, str | None] = field(default_factory=dict)

    def track(self, track: Track) -> Track:
        fresh = self.details.get(track.key)
        return fill_missing(track, fresh) if fresh else track

    def names_known(self, track: Track) -> bool:
        """False when the track's Apple artist was never answered for, or its answer was lost:
        its credits would then be guessed from the whole credit line."""
        return track.apple_artist_id is None or track.apple_artist_id in self.artist_names

    def credits(self, track: Track) -> list[Credit]:
        primary = self.artist_names.get(track.apple_artist_id) if track.apple_artist_id else None
        return credited(track, primary)


def fill_missing(track: Track, other: Track) -> Track:
    found = {name: value for name, value in other.model_dump().items() if value is not None}
    return track.model_copy(
        update={name: value for name, value in found.items() if getattr(track, name) is None}
    )


def read_catalog(store: JsonStore) -> Catalog:
    """A damaged file only costs fetching its own details again."""
    return Catalog(store.read_cache(TRACK_DETAILS) or {}, store.read_cache(ARTIST_NAMES) or {})
