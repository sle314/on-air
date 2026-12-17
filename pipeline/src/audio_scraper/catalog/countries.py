from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class Membership:
    state: str
    since: date
    until: date


# ISO 3166-1 codes. A state's membership ends the day before it declared independence; the
# federal republic that kept the name Yugoslavia until 2003 counts as Yugoslavia too.
FORMER_STATES: dict[str, tuple[Membership, ...]] = {
    "YU": (
        Membership("SI", date(1918, 12, 1), date(1991, 6, 24)),
        Membership("HR", date(1918, 12, 1), date(1991, 6, 24)),
        Membership("MK", date(1918, 12, 1), date(1991, 9, 7)),
        Membership("BA", date(1918, 12, 1), date(1992, 3, 2)),
        Membership("RS", date(1918, 12, 1), date(2003, 2, 3)),
        Membership("ME", date(1918, 12, 1), date(2003, 2, 3)),
        Membership("XK", date(1918, 12, 1), date(2003, 2, 3)),
    ),
    "XC": (
        Membership("CZ", date(1918, 10, 28), date(1992, 12, 31)),
        Membership("SK", date(1918, 10, 28), date(1992, 12, 31)),
    ),
}

# Codes MusicBrainz gives artists from states that no longer exist; their state today comes
# from where they started instead.
GONE_STATES = frozenset({"YU", "XC", "CS", "SU", "XG"})


def release_day(text: str | None) -> date | None:
    """MusicBrainz dates may be only a year or a month: those count from their first day."""
    if not text:
        return None
    year, month, day = [*text.split("-"), "1", "1"][:3]
    try:
        return date(int(year), int(month), int(day))
    except ValueError, IndexError:
        return None


def song_countries(states: set[str], first_released: date | None) -> dict[str, bool]:
    """The song's countries, each marked whether it's a former state: its artists' states
    today, plus a former state any of them was part of when the song first came out."""
    countries = dict.fromkeys(states, False)
    if first_released is None:
        return countries
    for former, members in FORMER_STATES.items():
        if any(
            member.state in states and member.since <= first_released <= member.until
            for member in members
        ):
            countries[former] = True
    return countries
