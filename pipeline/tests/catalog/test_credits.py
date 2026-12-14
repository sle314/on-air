import pytest

from audio_scraper.catalog.credits import credited, recording_key
from audio_scraper.domain.models import Track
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


def test_without_an_artist_id_or_name_the_credit_is_one_artist() -> None:
    assert [c.key for c in credited(song("A & B", "T"), None)] == ["name:a b"]
    unnamed = credited(song("A & B", "T", apple="5"), None)
    assert [(c.key, c.name) for c in unnamed] == [("apple:5", "A & B")]
    assert credited(song("", "T"), None) == []
