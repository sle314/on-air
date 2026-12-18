import calendar
from datetime import date
from pathlib import Path

import pytest
from pydantic import ValidationError

from audio_scraper.domain.shows import Show, TitleRule
from tests.factories import episode

SHOWS_DIR = Path(__file__).parents[2] / "shows"
RULE = TitleRule(all_of=("kurik",), any_of=("glazbeni", "jokic"))


@pytest.mark.parametrize(
    "title",
    [
        "GLAZBENI KURIKULUM BORISA JOKIĆA - 11.12.2026.",
        "GLAZBENI KURIKLULUM BORISA JOKIĆA - 06.05.2022",
        "YAMMATOV GLAZBENI KURIKULUM 26.12.2025",
        "Glazbeni kurikulum s Borisom Jokićem - 01.03.2024",
    ],
)
def test_title_rule_matches_show_variants(title: str) -> None:
    assert RULE.matches(title)


@pytest.mark.parametrize(
    "title",
    ["Radioaktivitet #76 - Kurikularna reforma", "60 OTKUCAJA BORISA JOKIĆA #12 - Zagreb"],
)
def test_title_rule_rejects_other_shows(title: str) -> None:
    assert not RULE.matches(title)


def test_title_rule_without_any_of_needs_only_all_of() -> None:
    assert TitleRule(all_of=("show",)).matches("The Show")


def test_load_show_file() -> None:
    show = Show.load(SHOWS_DIR / "glazbeni-kurikulum.toml")
    assert show.weekday is calendar.Day.FRIDAY
    assert show.titles == RULE


def test_with_air_date_uses_weekday() -> None:
    show = Show(slug="s", name="S", source="mixcloud", account="a", weekday=calendar.Day.FRIDAY)
    resolved = show.with_air_date(episode("Show - 15.2.2024.", "2024-02-16T13:00:26Z"))
    assert resolved.aired_on == date(2024, 2, 16)


def test_an_unknown_weekday_is_named_in_the_error() -> None:
    with pytest.raises(ValidationError, match="weekday"):
        Show(slug="s", name="S", source="mixcloud", account="a", weekday="Funday")
