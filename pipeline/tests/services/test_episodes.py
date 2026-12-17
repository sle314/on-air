import calendar
from datetime import date
from pathlib import Path

import pytest

from audio_scraper.config import Settings
from audio_scraper.domain.shows import Show, TitleRule
from audio_scraper.services.episodes import listed_episodes, missing_air_dates, show_episodes
from audio_scraper.storage import EPISODES as EPISODES_FILE
from audio_scraper.storage import JsonStore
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
EPISODES = [
    episode("KURIKULUM - 18.12.2026.", "2026-12-18T12:00:00Z"),
    episode("Other show - 12.12.2026.", "2026-12-12T12:00:00Z"),
    episode("KURIKULUM - 04.12.2026.", "2026-12-04T12:00:00Z"),
]


async def test_show_episodes_filters_dates_and_sorts(settings: Settings) -> None:
    context = make_context(settings, FakeSource(EPISODES), FakeRecognizer([]))
    found = await show_episodes(context, SHOW)
    assert [e.aired_on for e in found] == [date(2026, 12, 4), date(2026, 12, 18)]
    assert all(e.external_id.startswith("/station/") for e in found)


async def test_missing_air_dates_lists_skipped_weeks(settings: Settings) -> None:
    context = make_context(settings, FakeSource(EPISODES), FakeRecognizer([]))
    assert missing_air_dates(SHOW, await show_episodes(context, SHOW)) == [date(2026, 12, 11)]


def test_missing_air_dates_needs_weekday_and_episodes() -> None:
    assert missing_air_dates(SHOW, []) == []
    weekless = SHOW.model_copy(update={"weekday": None})
    assert (
        missing_air_dates(weekless, [episode().model_copy(update={"aired_on": date(2026, 12, 11)})])
        == []
    )


async def test_the_saved_listing_is_used_until_a_refresh(
    settings: Settings, tmp_path: Path
) -> None:
    listing = JsonStore(tmp_path / "listing")
    first = await listed_episodes(
        make_context(settings, FakeSource(EPISODES), FakeRecognizer([])),
        SHOW,
        listing,
        refresh=False,
    )
    assert len(first) == 2
    newer = make_context(settings, FakeSource(EPISODES[:1]), FakeRecognizer([]))
    assert await listed_episodes(newer, SHOW, listing, refresh=False) == first
    refreshed = await listed_episodes(newer, SHOW, listing, refresh=True)
    assert [e.aired_on for e in refreshed] == [date(2026, 12, 18)]
    assert listing.read(EPISODES_FILE) == refreshed


async def test_a_damaged_listing_is_fetched_again(
    settings: Settings, tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    listing = JsonStore(tmp_path / "listing")
    listing.write_text(EPISODES_FILE.filename, "[{")
    context = make_context(settings, FakeSource(EPISODES[:1]), FakeRecognizer([]))
    found = await listed_episodes(context, SHOW, listing, refresh=False)
    assert [e.aired_on for e in found] == [date(2026, 12, 18)]
    assert listing.read(EPISODES_FILE) == found
    assert [r.message for r in caplog.records] == ["listing_unreadable"]
