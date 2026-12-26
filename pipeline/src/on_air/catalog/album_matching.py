"""Which songs played live are which songs of a band's albums."""

import re

from on_air.catalog.credits import plain_title

# Songs played as one, as setlists and some albums write them: "Stronger / (You Drive Me) Crazy".
_MEDLEY = re.compile(r"\s+/\s+")
# "The Lord of Lightning, Pt. 1": live, both parts are often played as one song of the bare name.
_PART = re.compile(r"\s(?:pt|part)\s?\d+$")


def _parts(title: str) -> set[str]:
    return {key for part in _MEDLEY.split(title) if (key := plain_title(part))}


def album_song_keys(title: str) -> set[str]:
    """What a song of an album answers to: each song of a medley, and a part also by the
    bare name."""
    parts = _parts(title)
    return parts | {_PART.sub("", key) for key in parts}


def played_keys(title: str) -> set[str]:
    """What a song played live is: each song of a medley. A part stays that part, so one
    part never stands for another."""
    return _parts(title)
