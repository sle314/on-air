import calendar
from datetime import date
from pathlib import Path

import pytest

from on_air.config import Settings
from on_air.domain.models import Episode
from on_air.domain.shows import Show, TitleRule
from on_air.services.episodes import listed_episodes, missing_air_dates, show_episodes
from on_air.storage import EPISODES as EPISODES_FILE
from on_air.storage import JsonStore
from tests.conftest import make_context
from tests.factories import episode
from tests.fakes import FakeRecognizer, FakeSource

SHOW = Show(
    slug="show",
    name="Show",
    source="fake",
    account="station",
    weekday=calendar.Day.FRIDAY,
    titles=TitleRule(all_of=("kurikulum",)),
)


def upload(title: str, published: str) -> Episode:
    """An upload with an id of its own, as each one on a source has."""
    found = episode(title, published)
    return found.model_copy(update={"external_id": f"/{published[:10]}/"})


EPISODES = [
    upload("KURIKULUM - 18.12.2026.", "2026-12-18T12:00:00Z"),
    upload("Other show - 12.12.2026.", "2026-12-12T12:00:00Z"),
    upload("KURIKULUM - 04.12.2026.", "2026-12-04T12:00:00Z"),
]


async def test_show_episodes_filters_dates_and_sorts_and_skipped_weeks_are_missing(
    settings: Settings,
) -> None:
    context = make_context(settings, FakeSource(EPISODES), FakeRecognizer([]))
    found = await show_episodes(context, SHOW)
    assert [e.aired_on for e in found] == [date(2026, 12, 4), date(2026, 12, 18)]
    assert all(e.external_id.startswith("/station/") for e in found)
    assert missing_air_dates(SHOW, found) == [date(2026, 12, 11)]


async def test_a_saved_listing_is_topped_up_once_a_week_old_or_asked_and_read_whole_if_full(
    settings: Settings, tmp_path: Path
) -> None:
    listing = JsonStore(tmp_path / "listing")

    async def listed(source: list[Episode], today: date, **how: bool) -> list[date | None]:
        context = make_context(settings, FakeSource(source), FakeRecognizer([]))
        found = await listed_episodes(context, SHOW, listing, today=today, **how)
        assert listing.read(EPISODES_FILE) == found
        return [e.aired_on for e in found]

    assert await listed(EPISODES, date(2026, 12, 19)) == [date(2026, 12, 4), date(2026, 12, 18)]
    # Newest first: a new upload, the saved ones, then one never listed before, which a
    # listing that stops at the first saved episode doesn't reach.
    later = [
        upload("KURIKULUM - 25.12.2026.", "2026-12-26T20:00:00Z"),
        *EPISODES,
        upload("KURIKULUM - 27.11.2026.", "2026-11-27T12:00:00Z"),
    ]
    assert await listed(later, date(2026, 12, 24)) == [date(2026, 12, 4), date(2026, 12, 18)]
    topped_up = [date(2026, 12, 4), date(2026, 12, 18), date(2026, 12, 25)]
    assert await listed(later, date(2026, 12, 24), refresh=True) == topped_up
    assert await listed(later[1:], date(2027, 1, 5)) == topped_up
    assert await listed(later, date(2027, 1, 5), full=True) == [date(2026, 11, 27), *topped_up]


async def test_a_top_up_finds_a_late_upload_and_skips_a_list_read_lately_or_an_ended_show(
    settings: Settings, tmp_path: Path
) -> None:
    listing = JsonStore(tmp_path / "listing")
    saved = [upload("KURIKULUM - 18.12.2026.", "2026-12-18T12:00:00Z")]

    async def listed(source: list[Episode], today: date) -> list[date | None]:
        context = make_context(settings, FakeSource(source), FakeRecognizer([]))
        return [e.aired_on for e in await listed_episodes(context, SHOW, listing, today=today)]

    assert await listed(saved, date(2026, 12, 19)) == [date(2026, 12, 18)]
    # Uploaded after the 18th's, though it went up first: still within the margin.
    late = upload("KURIKULUM - 11.12.2026.", "2026-12-15T12:00:00Z")
    new = upload("KURIKULUM - 25.12.2026.", "2026-12-26T12:00:00Z")
    assert await listed([new, *saved, late], date(2026, 12, 19)) == [date(2026, 12, 18)]
    both = [date(2026, 12, 11), date(2026, 12, 18), date(2026, 12, 25)]
    assert await listed([new, *saved, late], date(2026, 12, 28)) == both
    # Read on the 28th: not again within the week, even with the newest a week old.
    newer = upload("KURIKULUM - 08.01.2027.", "2027-01-08T12:00:00Z")
    assert await listed([newer, new, *saved, late], date(2027, 1, 3)) == both
    # Nothing new for two months: the show has likely ended, read again only when asked.
    assert await listed([newer, new, *saved, late], date(2027, 3, 1)) == both


async def test_a_damaged_listing_is_fetched_again(
    settings: Settings, tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    listing = JsonStore(tmp_path / "listing")
    listing.write_text(EPISODES_FILE.filename, "[{")
    context = make_context(settings, FakeSource(EPISODES[:1]), FakeRecognizer([]))
    found = await listed_episodes(context, SHOW, listing, today=date(2026, 12, 19))
    assert [e.aired_on for e in found] == [date(2026, 12, 18)]
    assert listing.read(EPISODES_FILE) == found
    assert [r.message for r in caplog.records] == ["cache_file_damaged", "cache_file_set_aside"]
    assert len(list(listing.root.glob("*.damaged"))) == 1
