from collections.abc import Mapping
from dataclasses import dataclass, field

from on_air.config import Settings
from on_air.domain.bands import Band
from on_air.domain.concerts import BandConcerts, read_band_concerts, read_concerts_by_hand
from on_air.domain.models import Track
from on_air.domain.text import name_key
from on_air.setlists.songs import credit_of
from on_air.storage import JsonStore, UnreadableArtifactError


@dataclass(frozen=True)
class BandArtists:
    by_name: dict[str, str]
    # Slugs of bands with no readable concerts file, so neither name nor artist is known.
    unnamed: list[str]
    # Whoever wrote the songs the bands covered.
    covered: set[str] = field(default_factory=set)
    # Every song the bands played, by key, as the load writes one the radio never aired.
    songs: dict[str, Track] = field(default_factory=dict)

    @property
    def looked_up(self) -> list[str]:
        """Names asked about even when no radio song credits them."""
        return sorted(self.by_name.keys() | self.covered)


def band_artists(settings: Settings, *, by_hand_only: bool = False) -> BandArtists:
    """Each band whose concerts load, by the name its concerts give it, to its MusicBrainz id,
    and the artists of the songs it covered. A band that never aired, or an artist only
    covered, is credited on no radio song, so only this gets it looked up; likewise the songs
    the bands played. Also gives the bands that can't be named. Named from the files the load
    reads: with by_hand_only, only those written by hand."""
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
            found.covered.update(_covered(saved))
            found.songs.update(_songs(saved, band))
    return found


def _covered(saved: BandConcerts) -> set[str]:
    return {
        song.artist
        for concert in saved.concerts
        for concert_set in concert.sets
        for song in concert_set.songs
        if song.artist is not None
    }


def _songs(saved: BandConcerts, band: Band) -> dict[str, Track]:
    played = (
        credit_of(song, saved.band, band)
        for concert in saved.concerts
        for concert_set in concert.sets
        for song in concert_set.songs
        if song.counted
    )
    return {credit.track_key: credit.track for credit in played}


def _named_concerts(store: JsonStore, slug: str, *, by_hand_only: bool) -> BandConcerts | None:
    """As the load reads the band."""
    if by_hand_only:
        return read_concerts_by_hand(store, slug)
    return read_band_concerts(store, slug)


def chosen_artists(bands: Mapping[str, str], picked: Mapping[str, str]) -> dict[str, str]:
    """MusicBrainz artists picked by hand, by folded name, for every artist of that name: each
    band's own, then those picked in the artists file, which win."""
    return {name_key(name): mbid for name, mbid in bands.items()} | dict(picked)
