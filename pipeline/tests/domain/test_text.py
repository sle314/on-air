import pytest

from audio_scraper.domain.text import artist_match_key, fold, format_clock, normalize_name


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


DOTLESS = "\N{LATIN SMALL LETTER DOTLESS I}"


@pytest.mark.parametrize(
    ("ours", "theirs", "same"),
    [
        ("DANIELA PANČETOVIĆ", "Daniela Pančetović", True),
        (
            "Derya Yildirim & Grup Simsek",
            f"Derya Y{DOTLESS}ld{DOTLESS}r{DOTLESS}m & Grup Şimşek",
            True,
        ),
        ("Ricchi & Poveri", "Ricchi e Poveri", True),
        ("The Brothers and Sisters", "The Brothers & Sisters", True),
        ("Floyd Family Singers", "The Floyd Family Singers", True),
        ("Kandžija i Gole žene", "Kandžija & Gole žene", True),
        ("Soul", "Soul Asylum", False),
        ("The Expressions", "Lee Fields & the Expressions", False),
        ("I Monster", "Monster", False),
        ("E-40", "40", False),
    ],
)
def test_artist_names_match_across_spellings_of_and_letters_and_a_leading_the(
    ours: str, theirs: str, *, same: bool
) -> None:
    assert (artist_match_key(ours) == artist_match_key(theirs)) is same


@pytest.mark.parametrize(("name", "key"), [("The The", "the"), ("Y", "y"), ("The", "the")])
def test_a_name_of_only_joining_words_keeps_them(name: str, key: str) -> None:
    assert artist_match_key(name) == key
