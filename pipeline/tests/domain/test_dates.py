import calendar
from datetime import date

import pytest

from audio_scraper.domain.dates import parse_title_date, resolve_air_date, weekly_dates

FRIDAY = calendar.FRIDAY


@pytest.mark.parametrize(
    ("title", "expected"),
    [
        ("GLAZBENI KURIKULUM BORISA JOKIĆA - 11.12.2026.", date(2026, 12, 11)),
        ("Yammatov glazbeni kurikulum - 16. 02. 2018", date(2018, 2, 16)),
        ("Yammatov glazbeni kurikulum - 09.03. 2018", date(2018, 3, 9)),
        ("GLAZBENI KURIKULUM - 5.1.2024.", date(2024, 1, 5)),
        ("GLAZBENI KURIKULUM BORISA JOKIĆA 2021-02-05", date(2021, 2, 5)),
        ("No date here", None),
        ("Impossible 31.02.2024", None),
    ],
)
def test_parse_title_date(title: str, expected: date | None) -> None:
    assert parse_title_date(title) == expected


@pytest.mark.parametrize(
    ("title", "published_on", "expected"),
    [
        ("Show - 11.12.2026.", date(2026, 12, 11), date(2026, 12, 11)),
        ("Show - 20.06.2025", date(2025, 6, 20), date(2025, 6, 20)),
        ("Typo, a Thursday - 15.2.2024.", date(2024, 2, 16), date(2024, 2, 16)),
        ("Typo, a Saturday - 12.09.2026.", date(2026, 9, 11), date(2026, 9, 11)),
        ("Typo, a Monday - 04.04.2022", date(2022, 4, 8), date(2022, 4, 8)),
        ("Wrong month - 28.06.2021", date(2021, 5, 28), date(2021, 5, 28)),
        ("Uploaded late - 12.07. 2018", date(2018, 7, 17), date(2018, 7, 13)),
        ("No date", date(2026, 12, 12), date(2026, 12, 11)),
        ("No date, uploaded the evening before", date(2026, 12, 10), date(2026, 12, 11)),
    ],
)
def test_resolve_air_date_snaps_to_show_weekday(
    title: str, published_on: date, expected: date
) -> None:
    assert resolve_air_date(title, published_on, FRIDAY) == expected


def test_resolve_air_date_without_weekday_prefers_title() -> None:
    assert resolve_air_date("Show 3.3.2025", date(2025, 3, 9), None) == date(2025, 3, 3)
    assert resolve_air_date("Show", date(2025, 3, 9), None) == date(2025, 3, 9)
    assert resolve_air_date("Show 3.3.2015", date(2025, 3, 9), None) == date(2025, 3, 9)


def test_weekly_dates_starts_on_first_matching_weekday() -> None:
    fridays = weekly_dates(date(2026, 12, 1), date(2026, 12, 31), FRIDAY)
    assert fridays == [date(2026, 12, d) for d in (4, 11, 18, 25)]


def test_late_upload_keeps_stated_friday() -> None:
    assert resolve_air_date("Show - 01.03.2024", date(2024, 4, 2), FRIDAY) == date(2024, 3, 1)


def test_stated_date_far_from_upload_is_not_trusted() -> None:
    assert resolve_air_date("Show - 05.01.2018", date(2024, 4, 2), FRIDAY) == date(2024, 3, 29)


def test_mistyped_weekday_uploaded_on_the_eve_keeps_its_week() -> None:
    assert resolve_air_date("Show - 12.07.2018", date(2018, 7, 19), FRIDAY) == date(2018, 7, 13)


def test_late_upload_with_a_day_slip_keeps_the_nearest_show_day() -> None:
    assert resolve_air_date("Show 2026-03-07", date(2026, 3, 20), FRIDAY) == date(2026, 3, 6)


def test_a_show_day_in_the_title_cannot_be_after_the_upload() -> None:
    # Uploaded Monday 7 December with the next Friday's date typed by mistake.
    assert resolve_air_date("Show - 11.12.2026.", date(2026, 12, 7), FRIDAY) == date(2026, 12, 4)


def test_without_a_weekday_a_future_title_date_is_ignored() -> None:
    assert resolve_air_date("Mix 07.03.2026.", date(2026, 3, 1), None) == date(2026, 3, 1)
    assert resolve_air_date("Mix 02.03.2026.", date(2026, 3, 1), None) == date(2026, 3, 2)


@pytest.mark.parametrize(
    ("weekday", "title", "published_on", "expected"),
    [
        (None, "Show 01.03.2025", date(2025, 5, 30), date(2025, 3, 1)),
        (None, "Show 01.03.2025", date(2025, 5, 31), date(2025, 5, 31)),
        (FRIDAY, "Show 11.09.2026", date(2026, 12, 10), date(2026, 9, 11)),
        (FRIDAY, "Show 11.09.2026", date(2026, 12, 11), date(2026, 12, 11)),
    ],
)
def test_a_title_date_is_trusted_up_to_90_days_before_the_upload(
    weekday: int | None, title: str, published_on: date, expected: date
) -> None:
    assert resolve_air_date(title, published_on, weekday) == expected
