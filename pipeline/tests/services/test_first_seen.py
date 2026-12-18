from datetime import UTC, datetime
from pathlib import Path

from audio_scraper.services.first_seen import FirstSeenDates
from audio_scraper.storage import EPISODE, EPISODES, JsonStore, episode_dir
from tests.factories import episode

EARLY = datetime(2026, 10, 1, tzinfo=UTC)
LATER = datetime(2026, 11, 1, tzinfo=UTC)


def test_an_episode_never_saved_has_no_first_seen_date(tmp_path: Path) -> None:
    assert FirstSeenDates(tmp_path / "runs", tmp_path / "shows")(episode()) is None


def test_the_earliest_saved_date_wins(tmp_path: Path) -> None:
    runs, shows = tmp_path / "runs", tmp_path / "shows"
    found = episode()
    JsonStore(episode_dir(runs, found)).write(
        EPISODE, found.model_copy(update={"published_at": LATER})
    )
    JsonStore(shows / "one").write(EPISODES, [found.model_copy(update={"published_at": EARLY})])
    assert FirstSeenDates(runs, shows)(found) == EARLY


def test_a_damaged_listing_is_skipped(tmp_path: Path) -> None:
    runs, shows = tmp_path / "runs", tmp_path / "shows"
    found = episode()
    JsonStore(episode_dir(runs, found)).write(
        EPISODE, found.model_copy(update={"published_at": LATER})
    )
    (shows / "broken").mkdir(parents=True)
    (shows / "broken" / EPISODES.filename).write_text("{")
    assert FirstSeenDates(runs, shows)(found) == LATER
