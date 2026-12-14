import pytest

from audio_scraper.domain.text import fold, format_clock, normalize_name


def test_fold_strips_accents_and_case() -> None:
    assert fold("JOKIĆA Đorđe") == "jokica djordje"


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("Baba O'Riley", "baba o riley"),
        ("Glue (Original Mix)", "glue"),
        ("Song [Remastered 2011]", "song"),
        ("Artist feat. Someone Else", "artist"),
        ("Toots & The Maytals", "toots the maytals"),
        ("The Beatles", "beatles"),
        ("Song - 2011 Remaster", "song"),
    ],
)
def test_normalize_name(raw: str, expected: str) -> None:
    assert normalize_name(raw) == expected


@pytest.mark.parametrize(
    ("seconds", "expected"), [(0, "0:00:00"), (61.4, "0:01:01"), (3725, "1:02:05")]
)
def test_format_clock(seconds: float, expected: str) -> None:
    assert format_clock(seconds) == expected
