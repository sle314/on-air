import re

from on_air.domain.text import name_key

VARIOUS_ARTISTS = "Various Artists"
# How sources and radio tracklists name a compilation's many artists; all are one artist here.
_VARIOUS = frozenset(
    map(
        name_key,
        [
            "Various Artists",
            "Various Artist",
            "Various",
            "VA",
            "V.A.",
            "ExYu VA",
            "Ex-Yu VA",
            "Razni izvođači",
            "Razni",
        ],
    )
)
# Abbreviations kept in capitals when an all-capitals name is written normally.
_ABBREVIATIONS = frozenset(["DJ", "MC", "MF", "YU", "TV", "UK", "US", "USA", "II", "III", "IV"])
_WORD = re.compile(r"[^\W\d_](?:[^\W\d_]|')*")


def is_various_artists(name: str) -> bool:
    return name_key(name) in _VARIOUS


def display_name(name: str) -> str:
    """The name as it should read: one spelling for a compilation's artists, and a name of
    several words sent in capitals ("JIMMY STANIĆ") written normally. A single word in
    capitals is usually how the act spells itself (ABBA, IDLES), so it is kept."""
    name = name.strip()
    if is_various_artists(name):
        return VARIOUS_ARTISTS
    if " " not in name or name != name.upper() or name == name.lower():
        return name
    return _WORD.sub(_written_normally, name)


def _written_normally(word: re.Match[str]) -> str:
    text = word.group()
    return text if text in _ABBREVIATIONS else text[0] + text[1:].lower()
