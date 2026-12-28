from datetime import date, datetime, timedelta
from operator import attrgetter

from on_air.context import Context
from on_air.domain.dates import weekly_dates
from on_air.domain.models import Episode
from on_air.domain.shows import Show
from on_air.storage import EPISODES, LISTED_ON, JsonStore

# A weekly show's listing is read again once its newest episode, and the last reading, are
# older than this; one that has had nothing new for LISTING_ACTIVE_FOR has likely ended and
# is read again only when asked.
LISTING_STALE_AFTER = timedelta(days=7)
LISTING_ACTIVE_FOR = timedelta(days=60)
# A top-up reads back this far past the newest saved upload: an upload still processing then,
# or one put up late, may sit below it.
TOP_UP_MARGIN = timedelta(days=7)


async def show_episodes(
    context: Context, show: Show, *, since: datetime | None = None
) -> list[Episode]:
    """The show's episodes; from a source listing the newest first, only those uploaded since."""
    source = context.sources.by_name(show.source)
    found = []
    async for episode in source.account_episodes(show.account):
        if since and source.newest_first and episode.published_at < since:
            break
        if show.includes(episode):
            found.append(show.with_air_date(episode))
    return sorted(found, key=attrgetter("aired_on"))


async def listed_episodes(  # noqa: PLR0913 - the listing and how far to read it again
    context: Context,
    show: Show,
    listing: JsonStore,
    *,
    today: date,
    refresh: bool = False,
    full: bool = False,
) -> list[Episode]:
    """The saved listing, topped up with the episodes uploaded since its newest when refresh is
    asked or a new one is likely due, and read again whole when full is asked or there is none."""
    # A damaged listing reads as none, so it is fetched again; the damaged file is set aside.
    saved = None if full else listing.read_cache(EPISODES)
    if saved is not None and not refresh and not _due(saved, listing.read_cache(LISTED_ON), today):
        return saved
    if not saved:
        found = await show_episodes(context, show)
    else:
        newest = max(episode.published_at for episode in saved)
        new = await show_episodes(context, show, since=newest - TOP_UP_MARGIN)
        # By id, the fresh copy kept: the margin, or a source that can't stop early, lists
        # saved ones again.
        merged = {episode.external_id: episode for episode in [*saved, *new]}
        found = sorted(merged.values(), key=attrgetter("aired_on"))
    listing.write(EPISODES, found)
    listing.write(LISTED_ON, today)
    return found


def _due(saved: list[Episode], listed_on: date | None, today: date) -> bool:
    """Whether a new episode is likely out: the newest is over a week old but the show not
    ended, and the listing wasn't read in the last week."""
    if not saved:
        return False
    age = today - max(episode.published_at.date() for episode in saved)
    recently_read = listed_on is not None and today - listed_on <= LISTING_STALE_AFTER
    return LISTING_STALE_AFTER < age <= LISTING_ACTIVE_FOR and not recently_read


def missing_air_dates(show: Show, episodes: list[Episode]) -> list[date]:
    aired = sorted(episode.aired_on for episode in episodes if episode.aired_on)
    if show.weekday is None or not aired:
        return []
    return [day for day in weekly_dates(aired[0], aired[-1], show.weekday) if day not in aired]
