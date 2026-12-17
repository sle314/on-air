from datetime import date

import pytest

from audio_scraper.catalog.countries import release_day, song_countries


@pytest.mark.parametrize(
    ("states", "released", "expected"),
    [
        # A Belgrade band in 1986: Serbia today, Yugoslavia then.
        ({"RS"}, date(1986, 1, 1), {"RS": False, "YU": True}),
        # A modern Croatian band.
        ({"HR"}, date(2015, 3, 1), {"HR": False}),
        # Croatia left in 1991, Serbia stayed in the Yugoslavia of 1992-2003.
        ({"HR"}, date(1995, 1, 1), {"HR": False}),
        ({"RS"}, date(1999, 1, 1), {"RS": False, "YU": True}),
        ({"SK"}, date(1980, 1, 1), {"SK": False, "XC": True}),
        ({"GB", "RS"}, date(1985, 1, 1), {"GB": False, "RS": False, "YU": True}),
        # Without a first release date, only today's states.
        ({"RS"}, None, {"RS": False}),
        # Out four days after Croatia's independence.
        ({"HR"}, release_day("1991-06-28"), {"HR": False}),
        # Croatia declared independence on 25 June 1991, Serbia and Montenegro replaced the
        # Yugoslav federation on 4 February 2003.
        ({"HR"}, date(1991, 6, 24), {"HR": False, "YU": True}),
        ({"HR"}, date(1991, 6, 25), {"HR": False}),
        ({"RS"}, date(2003, 2, 3), {"RS": False, "YU": True}),
        ({"RS"}, date(2003, 2, 4), {"RS": False}),
    ],
)
def test_a_song_gets_a_former_state_only_when_released_inside_it(
    states: set[str], released: date | None, expected: dict[str, bool]
) -> None:
    assert song_countries(states, released) == expected


@pytest.mark.parametrize(
    ("text", "day"),
    [
        ("1986", date(1986, 1, 1)),
        ("1986-05", date(1986, 5, 1)),
        ("1986-05-20", date(1986, 5, 20)),
        ("", None),
        (None, None),
        ("soon", None),
    ],
)
def test_partial_release_dates_count_from_their_first_day(
    text: str | None, day: date | None
) -> None:
    assert release_day(text) == day
