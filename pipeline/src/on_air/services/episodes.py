from datetime import date
from operator import attrgetter

from on_air.context import Context
from on_air.domain.dates import weekly_dates
from on_air.domain.models import Episode
from on_air.domain.shows import Show
from on_air.storage import EPISODES, JsonStore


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
    # A damaged listing reads as none, so it is fetched again; the damaged file is set aside.
    if not refresh and (saved := listing.read_cache(EPISODES)) is not None:
        return saved
    found = await show_episodes(context, show)
    listing.write(EPISODES, found)
    return found


def missing_air_dates(show: Show, episodes: list[Episode]) -> list[date]:
    aired = sorted(episode.aired_on for episode in episodes if episode.aired_on)
    if show.weekday is None or not aired:
        return []
    return [day for day in weekly_dates(aired[0], aired[-1], show.weekday) if day not in aired]
