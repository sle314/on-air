import logging
from datetime import datetime
from pathlib import Path

from audio_scraper.domain.models import Episode
from audio_scraper.storage import (
    EPISODE,
    EPISODES,
    JsonStore,
    UnreadableArtifactError,
    UnsafeEpisodeIdError,
    episode_dir,
)

LOG = logging.getLogger(__name__)

type EpisodeKey = tuple[str, str]


class FirstSeenDates:
    """The date an episode was saved with in a show's listing or its analysis, so one its
    site gives no date for keeps the date it was first seen, not the day of each listing."""

    def __init__(self, runs_dir: Path, listings_dir: Path) -> None:
        self._runs_dir = runs_dir
        self._listings_dir = listings_dir
        self._listed: dict[EpisodeKey, datetime] | None = None

    def __call__(self, episode: Episode) -> datetime | None:
        saved = (self._analysed(episode), self._listings().get(_key(episode)))
        return min((day for day in saved if day), default=None)

    def _analysed(self, episode: Episode) -> datetime | None:
        try:
            saved = JsonStore(episode_dir(self._runs_dir, episode)).read(EPISODE)
        except UnsafeEpisodeIdError:
            return None
        except UnreadableArtifactError:
            LOG.warning("first_seen_unreadable", extra={"url": episode.url}, exc_info=True)
            return None
        return saved.published_at if saved else None

    def _listings(self) -> dict[EpisodeKey, datetime]:
        if self._listed is None:
            self._listed = {}
            for path in sorted(self._listings_dir.glob(f"*/{EPISODES.filename}")):
                for episode in _read_listing(path.parent):
                    key = _key(episode)
                    known = self._listed.get(key, episode.published_at)
                    self._listed[key] = min(known, episode.published_at)
        return self._listed


def _key(episode: Episode) -> EpisodeKey:
    return episode.source, episode.external_id


def _read_listing(directory: Path) -> list[Episode]:
    try:
        return JsonStore(directory).read(EPISODES) or []
    except UnreadableArtifactError:
        LOG.warning("first_seen_unreadable", extra={"path": str(directory)}, exc_info=True)
        return []
