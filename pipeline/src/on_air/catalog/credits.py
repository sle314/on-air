import re
from collections.abc import Iterable
from dataclasses import dataclass

from on_air.catalog.artist_names import display_name, is_various_artists
from on_air.domain.models import Track
from on_air.domain.text import fold, name_key, words

_ISRC = re.compile(r"^[A-Z]{2}[A-Z0-9]{3}\d{7}$")
_NOT_ISRC = re.compile(r"[^A-Z0-9]")
_MORE = re.compile(r"^\s*(?:,|&|(?:feat\.?|ft\.?|featuring)\s)", re.IGNORECASE)
_BETWEEN = re.compile(r"\s*,\s*|\s+&\s+|\s+(?:feat\.?|ft\.?|featuring)\s+", re.IGNORECASE)
_INNER_BRACKETS = re.compile(r"(?:^|\s+|(?<=[)\]]))[(\[]([^()\[\]]*)[)\]](?=[\s()\[\]]|$)")
_LAST_DASH_PART = re.compile(r"\s+[-\u2013\u2014]\s+((?:(?!\s[-\u2013\u2014]\s).)*)$")
_VERSION_WORDS = frozenset(
    "live uzivo remix remixed remiks mix mixed rmx edit re remaster remastered rerecorded"  # noqa: SIM905
    " recorded version verzija acoustic akusticno demo mono stereo instrumental extended radio"
    " single original unplugged rework reprise vip dub".split()
)
_DETERMINERS = frozenset(["a", "an", "the", "my", "your", "our", "this"])
_YEAR = re.compile(r"\d{4}")
_FEATURING = frozenset(["feat", "ft", "featuring"])
_PART_WORDS = frozenset(["part", "pt", "vol", "chapter", "dio"])
_VERSION_ENDINGS = frozenset(["remix", "remiks", "mix", "rmx", "edit", "version", "verzija"])


@dataclass(frozen=True)
class Credit:
    key: str
    name: str
    apple_id: str | None = None

    @property
    def name_key(self) -> str:
        return name_key(self.name)


def song_key(track: Track) -> str:
    return f"{name_key(track.artist)}|{name_key(track.title)}"


def version_key(lead: Credit | None, title: str) -> str:
    """The lead artist and the title without the bracketed or dashed parts that only name a
    version ("(Live)", "[Remix]", " - 2011 Remaster"); recordings that share it are versions
    of one song. When unsure a part stays, so different songs are never merged. Empty when
    either side folds to nothing."""
    plain = plain_title(title)
    if not (lead and lead.name_key and plain):
        return ""
    return f"{lead.name_key}|{plain}"


def plain_title(title: str) -> str:
    """The folded title without the parts that only name a version."""
    return words(_without_version_parts(fold(title)))


def _without_version_parts(text: str) -> str:
    """Brackets first, so a version tag after a dashed subtitle never takes the subtitle."""
    while True:
        shorter = _INNER_BRACKETS.sub(_drop_version, text)
        if shorter == text:
            shorter = _LAST_DASH_PART.sub(_drop_version, text)
        if shorter == text:
            return text
        text = shorter


def search_title(title: str) -> str:
    """The title as written, without the parts that only name a version: what MusicBrainz,
    whose titles carry no "(feat. X)" or "- 2011 Remaster", is asked for."""
    return " ".join(_without_version_parts(title).split()) or title


def names_a_version(title: str) -> bool:
    """Whether the title has a part that only names a version."""
    return plain_title(title) != words(fold(title))


def _drop_version(part: re.Match[str]) -> str:
    return "" if _names_a_version(words(fold(part[1]))) else part[0]


def _names_a_version(part: str) -> bool:
    """When every word besides years is a version word, when it opens with a featured credit
    or a live venue, or when it ends like "X Remix". A part that names a part of the song
    ("Part 2 Remix") or reads as a phrase ("On the Radio") stays."""
    named = [word for word in part.split() if not _YEAR.fullmatch(word)]
    if not named or any(word in _PART_WORDS for word in named):
        return False
    if named[0] in _FEATURING or _names_a_venue(named):
        return True
    if any(word.isdigit() for word in named):
        return False
    return all(word in _VERSION_WORDS for word in named) or named[-1] in _VERSION_ENDINGS


def _names_a_venue(named: list[str]) -> bool:
    match named:
        case ["live", "at" | "from", _, *_]:
            return True
        case ["live", "in", place, *_]:
            return place not in _DETERMINERS  # "Live in the Moment" is a phrase, not a venue
        case _:
            return False


def recording_key(track: Track) -> str:
    """The recording a track is, whichever Shazam entry it was found under. The ISRC names
    it; without one only the exact artist and title do, so that covers, live takes and
    remixes ("Song (Live)", "Song - 2011 Remaster") stay apart."""
    isrc = isrc_of(track)
    return f"isrc:{isrc}" if isrc else f"name:{song_key(track)}"


def same_song(one: Track, other: Track) -> bool:
    """One recording, or the same artist's same title under a version's name: Shazam files one
    song under several entries (an album, a remaster, a compilation)."""
    if recording_key(one) == recording_key(other):
        return True
    title = plain_title(one.title)
    return (
        bool(title)
        and name_key(one.artist) == name_key(other.artist)
        and title == plain_title(other.title)
    )


def isrc_of(track: Track) -> str | None:
    """The track's ISRC in its plain form ("USRC17607839"), or None when it isn't one."""
    isrc = _NOT_ISRC.sub("", (track.isrc or "").upper())
    return isrc if _ISRC.match(isrc) else None


def credited(track: Track, primary_name: str | None) -> list[Credit]:
    """Shazam names only the first credited artist by id. Further names are split off the
    credit only after that artist's own name: splitting on "&" alone would break "Nick Cave
    & The Bad Seeds" in two."""
    if not track.apple_artist_id:
        return _named([track.artist])
    shown = display_name(primary_name or track.artist)
    if is_various_artists(shown):
        # One artist for every compilation, holding none of the store's ids: each id may
        # belong to one artist only, and the store gives compilations several.
        primary = Credit(_name_credit_key(shown), shown)
    else:
        primary = Credit(f"apple:{track.apple_artist_id}", shown, track.apple_artist_id)
    if not primary_name:
        return [primary]
    return [primary, *_named(_after(track.artist, primary_name))]


def _after(credit: str, primary: str) -> list[str]:
    if credit[: len(primary)].casefold() != primary.casefold():
        return []
    rest = credit[len(primary) :]
    return _BETWEEN.split(rest) if _MORE.match(rest) else []


def _named(names: Iterable[str]) -> list[Credit]:
    shown = (display_name(name) for name in names if name_key(name))
    return [Credit(_name_credit_key(name), name) for name in shown]


def _name_credit_key(name: str) -> str:
    return f"name:{name_key(name)}"
