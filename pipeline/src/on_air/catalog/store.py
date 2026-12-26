from collections.abc import Mapping
from collections.abc import Set as AbstractSet
from dataclasses import dataclass, field, replace
from functools import cached_property

from on_air.catalog.credits import Credit, credited, name_credit
from on_air.domain.models import Track
from on_air.domain.text import artist_match_key
from on_air.storage import ARTIST_NAMES, TRACK_DETAILS, JsonStore


@dataclass(frozen=True)
class Catalog:
    """Song details fetched again for songs first saved without them, and artist names by
    Apple id: kept on disk, so each is fetched once."""

    details: Mapping[str, Track] = field(default_factory=dict)
    artist_names: Mapping[str, str | None] = field(default_factory=dict)
    # More names that mean one artist, by match key, beside the store's own artist names.
    acts: frozenset[str] = frozenset()
    # The one artist's name for names the store keeps apart, by folded name.
    same: Mapping[str, str] = field(default_factory=dict)
    # Names credited beside artists that are none, such as a label, as written.
    not_artists: frozenset[str] = frozenset()

    def track(self, track: Track) -> Track:
        fresh = self.details.get(track.key)
        return fill_missing(track, fresh) if fresh else track

    def names_known(self, track: Track) -> bool:
        """False when the track's Apple artist was never answered for, or its answer was lost:
        its credits would then be guessed from the whole credit line."""
        return track.apple_artist_id is None or track.apple_artist_id in self.artist_names

    def credits(self, track: Track, acts: AbstractSet[str] = frozenset()) -> list[Credit]:
        primary = self.artist_names.get(track.apple_artist_id) if track.apple_artist_id else None
        found = credited(track, primary, self._store_acts | self._not_artists | self.acts | acts)
        artists = [
            credit for credit in found if artist_match_key(credit.name) not in self._not_artists
        ]
        return _once_each([self._as_one(credit) for credit in artists or found])

    def _as_one(self, credit: Credit) -> Credit:
        """An artist under the name it shares with the others it is: a store's artist keeps
        its id, and the namesake step makes one artist of them all."""
        name = self.same.get(credit.name_key)
        if name is None:
            return credit
        return replace(credit, name=name) if credit.apple_id else name_credit(name)

    @cached_property
    def _not_artists(self) -> frozenset[str]:
        return frozenset(artist_match_key(name) for name in self.not_artists)

    @cached_property
    def _store_acts(self) -> frozenset[str]:
        return frozenset(artist_match_key(name) for name in self.artist_names.values() if name)


def _once_each(found: list[Credit]) -> list[Credit]:
    seen: set[str] = set()
    kept = []
    for credit in found:
        if credit.name_key not in seen:
            seen.add(credit.name_key)
            kept.append(credit)
    return kept


def fill_missing(track: Track, other: Track) -> Track:
    found = {name: value for name, value in other.model_dump().items() if value is not None}
    return track.model_copy(
        update={name: value for name, value in found.items() if getattr(track, name) is None}
    )


def read_catalog(store: JsonStore) -> Catalog:
    """A damaged file only costs fetching its own details again."""
    return Catalog(store.read_cache(TRACK_DETAILS) or {}, store.read_cache(ARTIST_NAMES) or {})
