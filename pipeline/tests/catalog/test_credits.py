import pytest

from on_air.catalog.credits import Credit, credited, recording_key, search_title, version_key
from on_air.domain.models import Track
from tests.factories import track


def song(artist: str, title: str, isrc: str | None = None, apple: str | None = None) -> Track:
    return track("k", artist, title).model_copy(update={"isrc": isrc, "apple_artist_id": apple})


def test_one_isrc_is_one_recording_whatever_shazam_called_it() -> None:
    assert recording_key(song("Queen", "Somebody To Love", "GB-UM7-14-05411")) == (
        recording_key(song("Queen", "Somebody to Love (Remastered)", "gbum71405411"))
    )


@pytest.mark.parametrize(
    "other",
    [
        song("Aretha Franklin", "Respect"),
        song("Otis Redding", "Respect (Live)"),
        song("Otis Redding", "Respect - 2011 Remaster"),
    ],
)
def test_covers_and_versions_without_an_isrc_stay_apart(other: Track) -> None:
    assert recording_key(song("Otis Redding", "Respect")) != recording_key(other)


def test_without_an_isrc_only_spelling_is_forgiven() -> None:
    assert recording_key(song("Đorđe Balašević", "Ratni  Profiteri")) == (
        recording_key(song("Djordje Balasevic", "ratni profiteri"))
    )
    assert recording_key(song("A", "B", "not-an-isrc")).startswith("name:")


def test_a_band_named_with_an_ampersand_stays_one_artist() -> None:
    found = credited(
        song("Nick Cave & The Bad Seeds", "Red Right Hand", apple="1"), "Nick Cave & The Bad Seeds"
    )
    assert [(c.key, c.name) for c in found] == [("apple:1", "Nick Cave & The Bad Seeds")]


@pytest.mark.parametrize(
    ("credit", "names"),
    [
        (
            "Vlada Divljan, Srđan Gojković Gile, Ivan Piko Stančić & Zoran Radomirović Švaba",
            [
                "Vlada Divljan",
                "Srđan Gojković Gile",
                "Ivan Piko Stančić",
                "Zoran Radomirović Švaba",
            ],
        ),
        ("Vlada Divljan feat. Gile", ["Vlada Divljan", "Gile"]),
        ("Vlada Divljan & Ljetno Kino", ["Vlada Divljan", "Ljetno Kino"]),
        ("Vladan Divljan & Others", ["Vlada Divljan"]),
        ("Vlada Divljanović", ["Vlada Divljan"]),
    ],
)
def test_names_after_the_primary_artist_are_credited_too(credit: str, names: list[str]) -> None:
    found = credited(song(credit, "Pruža", apple="9"), "Vlada Divljan")
    assert [c.name for c in found] == names
    assert found[0].apple_id == "9"
    assert all(c.apple_id is None for c in found[1:])


@pytest.mark.parametrize(
    ("credit", "names"),
    [
        # Known as one artist: not split.
        ("Calexico & Iron & Wine", ["Calexico", "Iron & Wine"]),
        # The first artist's name runs on into a known one, credited instead.
        ("Calexico & Friends & Iron & Wine", ["Calexico & Friends", "Iron & Wine"]),
        ("Calexico & Iron & Fire", ["Calexico", "Iron", "Fire"]),
    ],
)
def test_names_known_as_one_artist_stay_together(credit: str, names: list[str]) -> None:
    acts = {"iron wine", "calexico friends"}
    found = credited(song(credit, "T", apple="9"), "Calexico", acts)
    assert [c.name for c in found] == names
    assert found[0].apple_id == ("9" if names[0] == "Calexico" else None)


def test_without_an_artist_id_or_name_the_credit_is_one_artist() -> None:
    assert [c.key for c in credited(song("A & B", "T"), None)] == ["name:a b"]
    # Unless every part is an artist known as one.
    acts = {"a", "b", "a c", "d"}
    assert [c.name for c in credited(song("A & B", "T"), None, acts)] == ["A", "B"]
    assert [c.name for c in credited(song("A & C, D", "T"), None, acts)] == ["A & C", "D"]
    assert [c.name for c in credited(song("A & E", "T"), None, acts)] == ["A & E"]
    unnamed = credited(song("A & B", "T", apple="5"), None)
    assert [(c.key, c.name) for c in unnamed] == [("apple:5", "A & B")]
    assert credited(song("", "T"), None) == []


QUEEN = Credit("apple:3296287", "Queen", "3296287")


@pytest.mark.parametrize(
    "title",
    [
        "Song (Live)",
        "Song (feat. X) [Remix]",
        "Song - 2011 Remaster",
        "Song \u2013 Remastered 2009",
        "Song (Live) - 2011 Remaster",
        "Song (Remix (Extended))",
        "Song - Live at Wembley - 2011 Remaster",
        "Song (U\u017eivo)",
        "Song (Live in Zagreb 1999)",
        "Song (Tiesto 2011 Remix)",
        "Song (Live at Budokan '78)",
    ],
)
def test_a_title_naming_a_version_keys_like_the_song(title: str) -> None:
    assert version_key(QUEEN, title) == "queen|song"


@pytest.mark.parametrize(
    ("title", "key"),
    [
        ("Song (Part 1)", "queen|song part 1"),
        ("Hey - You (Live)", "queen|hey you"),
        ("(Intro)", "queen|intro"),
        ("Song (1999)", "queen|song 1999"),
        ("Song (Live Your Life)", "queen|song live your life"),
        ("Song - 2011 Remaster (Part 2)", "queen|song 2011 remaster part 2"),
        ("(Re)Born", "queen|re born"),
        ("Song - Live at Wembley (Part 2)", "queen|song live at wembley part 2"),
        ("Song (Live in the Moment)", "queen|song live in the moment"),
    ],
)
def test_title_parts_naming_something_else_stay(title: str, key: str) -> None:
    assert version_key(QUEEN, title) == key


def test_titles_fold_like_song_keys() -> None:
    assert version_key(QUEEN, "Don\u2019t Stop Me Now (Live)") == version_key(
        QUEEN, "Don't stop me now"
    )


def test_without_a_lead_or_a_title_there_is_no_key() -> None:
    assert version_key(None, "Song") == ""
    assert version_key(QUEEN, "(Live)") == ""


@pytest.mark.parametrize(
    ("title", "searched"),
    [
        ("Can't Fight the Feeling (feat. Menahan Street Band)", "Can't Fight the Feeling"),
        ("Ready to Die (2005 Remaster)", "Ready to Die"),
        ("Đurđevdan - Live at Tašmajdan 1990", "Đurđevdan"),
        ("Live in the Moment", "Live in the Moment"),
        ("(Live)", "(Live)"),
    ],
)
def test_a_search_title_keeps_the_title_as_written_without_its_version_parts(
    title: str, searched: str
) -> None:
    assert search_title(title) == searched


def test_every_compilation_is_credited_to_one_various_artists() -> None:
    found = [
        credited(song("Various Artists", "A", apple="36270"), "Various Artists"),
        credited(song("ExYu VA", "B", apple="1766528142"), "ExYu VA"),
        credited(song("V.A.", "C"), None),
    ]
    assert {credit.key for line in found for credit in line} == {"name:various artists"}
    assert {credit.name for line in found for credit in line} == {"Various Artists"}
    assert {credit.apple_id for line in found for credit in line} == {None}


@pytest.mark.parametrize(
    ("sent", "shown"),
    [
        ("JIMMY STANIĆ", "Jimmy Stanić"),
        ("MILKA ČAKARUN-LENAC", "Milka Čakarun-Lenac"),
        ("MF DOOM", "MF Doom"),
        ("DON'T STOP BAND", "Don't Stop Band"),
        # One word in capitals is how the act spells itself.
        ("ABBA", "ABBA"),
        ("R.E.M.", "R.E.M."),
        ("Nick Cave & The Bad Seeds", "Nick Cave & The Bad Seeds"),
    ],
)
def test_a_name_of_several_words_in_capitals_is_written_normally(sent: str, shown: str) -> None:
    assert [credit.name for credit in credited(song(sent, "Song"), None)] == [shown]
