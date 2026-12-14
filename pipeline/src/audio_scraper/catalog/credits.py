import re
from collections.abc import Iterable
from dataclasses import dataclass

from audio_scraper.domain.models import Track
from audio_scraper.domain.text import fold, words

_ISRC = re.compile(r"^[A-Z]{2}[A-Z0-9]{3}\d{7}$")
_NOT_ISRC = re.compile(r"[^A-Z0-9]")
_MORE = re.compile(r"^\s*(?:,|&|(?:feat\.?|ft\.?|featuring)\s)", re.IGNORECASE)
_BETWEEN = re.compile(r"\s*,\s*|\s+&\s+|\s+(?:feat\.?|ft\.?|featuring)\s+", re.IGNORECASE)


@dataclass(frozen=True)
class Credit:
    key: str
    name: str
    apple_id: str | None = None

    @property
    def name_key(self) -> str:
        return name_key(self.name)


def name_key(text: str) -> str:
    return words(fold(text))


def song_key(track: Track) -> str:
    return f"{name_key(track.artist)}|{name_key(track.title)}"


def recording_key(track: Track) -> str:
    """The recording a track is, whichever Shazam entry it was found under. The ISRC names
    it; without one only the exact artist and title do, so that covers, live takes and
    remixes ("Song (Live)", "Song - 2011 Remaster") stay apart."""
    isrc = _NOT_ISRC.sub("", (track.isrc or "").upper())
    return f"isrc:{isrc}" if _ISRC.match(isrc) else f"name:{song_key(track)}"


def credited(track: Track, primary_name: str | None) -> list[Credit]:
    """Shazam names only the first credited artist by id. Further names are split off the
    credit only after that artist's own name: splitting on "&" alone would break "Nick Cave
    & The Bad Seeds" in two."""
    if not track.apple_artist_id:
        return _named([track.artist])
    primary = Credit(
        f"apple:{track.apple_artist_id}", primary_name or track.artist, track.apple_artist_id
    )
    if not primary_name:
        return [primary]
    return [primary, *_named(_after(track.artist, primary_name))]


def _after(credit: str, primary: str) -> list[str]:
    if credit[: len(primary)].casefold() != primary.casefold():
        return []
    rest = credit[len(primary) :]
    return _BETWEEN.split(rest) if _MORE.match(rest) else []


def _named(names: Iterable[str]) -> list[Credit]:
    return [Credit(f"name:{name_key(name)}", name.strip()) for name in names if name_key(name)]
