import logging
from datetime import date
from operator import attrgetter

from audio_scraper.context import Context
from audio_scraper.domain.dates import weekly_dates
from audio_scraper.domain.models import Episode
from audio_scraper.domain.shows import Show
from audio_scraper.storage import EPISODES, JsonStore, UnreadableArtifactError

LOG = logging.getLogger(__name__)


async def show_episodes(context: Context, show: Show) -> list[Episode]:
    source = context.sources.by_name(show.source)
    found = [
        show.with_air_date(episode)
        async for episode in source.account_episodes(show.account)
        if show.includes(episode)
    ]
    return sorted(found, key=attrgetter("aired_on"))


async def listed_episodes(
    context: Context, show: Show, listing: JsonStore, *, refresh: bool
) -> list[Episode]:
    """The saved listing, fetched and saved again when there is none or refresh is asked."""
    if not refresh and (saved := _saved(listing)) is not None:
        return saved
    found = await show_episodes(context, show)
    listing.write(EPISODES, found)
    return found


def missing_air_dates(show: Show, episodes: list[Episode]) -> list[date]:
    aired = sorted(episode.aired_on for episode in episodes if episode.aired_on)
    if show.weekday is None or not aired:
        return []
    return [day for day in weekly_dates(aired[0], aired[-1], show.weekday) if day not in aired]


def _saved(listing: JsonStore) -> list[Episode] | None:
    """A damaged listing is fetched again."""
    try:
        return listing.read(EPISODES)
    except UnreadableArtifactError:
        LOG.warning("listing_unreadable", extra={"path": str(listing.root)}, exc_info=True)
        return None
