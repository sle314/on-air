from collections.abc import Mapping
from dataclasses import dataclass

from on_air.config import Settings
from on_air.domain.bands import Band
from on_air.domain.concerts import BandConcerts, read_concerts, read_concerts_by_hand
from on_air.domain.text import name_key
from on_air.storage import JsonStore, UnreadableArtifactError


@dataclass(frozen=True)
class BandArtists:
    by_name: dict[str, str]
    # Slugs of bands with no readable concerts file, so neither name nor artist is known.
    unnamed: list[str]


def band_artists(settings: Settings, *, by_hand_only: bool = False) -> BandArtists:
    """Each band whose concerts load, by the name its concerts give it, to its MusicBrainz id.
    A band that never aired is credited on no radio song, so only this gets it looked up. Also
    gives the bands that can't be named. Named from the files the load reads: with by_hand_only,
    only those written by hand."""
    store = JsonStore(settings.concerts_dir)
    found = BandArtists({}, [])
    for path in sorted(settings.bands_dir.glob("*.toml")):
        band = Band.load(path)
        try:
            saved = _named_concerts(store, band.slug, by_hand_only=by_hand_only)
        except UnreadableArtifactError:
            found.unnamed.append(band.slug)
            continue
        if saved:
            found.by_name[saved.band] = band.mbid
    return found


def _named_concerts(store: JsonStore, slug: str, *, by_hand_only: bool) -> BandConcerts | None:
    """As the load reads the band: by the synced file, else the one written by hand."""
    if by_hand_only:
        return read_concerts_by_hand(store, slug)
    return read_concerts(store, slug) or read_concerts_by_hand(store, slug)


def chosen_artists(bands: Mapping[str, str], picked: Mapping[str, str]) -> dict[str, str]:
    """MusicBrainz artists picked by hand, by folded name, for every artist of that name: each
    band's own, then those picked in the artists file, which win."""
    return {name_key(name): mbid for name, mbid in bands.items()} | dict(picked)
