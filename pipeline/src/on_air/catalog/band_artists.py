from collections.abc import Mapping

from on_air.config import Settings
from on_air.domain.bands import Band
from on_air.domain.concerts import read_concerts, read_concerts_by_hand
from on_air.domain.text import name_key
from on_air.storage import JsonStore


def band_artists(settings: Settings) -> dict[str, str]:
    """Each band whose concerts load, by the name its concerts give it, to its MusicBrainz id.
    A band that never aired is credited on no radio song, so only this gets it looked up."""
    store = JsonStore(settings.concerts_dir)
    found: dict[str, str] = {}
    for path in sorted(settings.bands_dir.glob("*.toml")):
        band = Band.load(path)
        # As a load names it: by the synced file, else the one written by hand.
        if saved := read_concerts(store, band.slug) or read_concerts_by_hand(store, band.slug):
            found[saved.band] = band.mbid
    return found


def chosen_artists(bands: Mapping[str, str], picked: Mapping[str, str]) -> dict[str, str]:
    """MusicBrainz artists picked by hand, by folded name, for every artist of that name: each
    band's own, then those picked in the artists file, which win."""
    return {name_key(name): mbid for name, mbid in bands.items()} | dict(picked)
