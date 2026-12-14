import re
from contextlib import suppress
from datetime import date, timedelta

MAX_DAYS_UPLOADED_EARLY = 7
MAX_DAYS_UPLOADED_LATE = 90

_DATE_PATTERNS = (
    (re.compile(r"(\d{4})-(\d{1,2})-(\d{1,2})"), (1, 2, 3)),
    (re.compile(r"(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})"), (3, 2, 1)),
)


def parse_title_date(title: str) -> date | None:
    for pattern, (year, month, day) in _DATE_PATTERNS:
        if found := pattern.search(title):
            with suppress(ValueError):
                return date(int(found[year]), int(found[month]), int(found[day]))
    return None


def latest_weekday(on_or_before: date, weekday: int) -> date:
    return on_or_before - timedelta(days=(on_or_before.weekday() - weekday) % 7)


def resolve_air_date(title: str, published_on: date, weekday: int | None) -> date:
    """Trust the date in the title only if it is plausible, since uploaders often mistype it.

    Without one, an upload counts for the air day up to a day after it: uploads can come the
    evening before, and an upload just past local midnight still carries yesterday's UTC date.
    """
    stated = parse_title_date(title)
    if weekday is None:
        on_time = (
            stated and _close(stated, published_on) and stated <= published_on + timedelta(days=1)
        )
        return stated if on_time else published_on
    fitting = _air_days_near(stated, published_on, weekday) if stated else []
    if fitting:
        return min(fitting, key=lambda day: _typo_rank(day, stated, published_on))
    return latest_weekday(published_on + timedelta(days=1), weekday)


def weekly_dates(first: date, last: date, weekday: int) -> list[date]:
    start = first + timedelta(days=(weekday - first.weekday()) % 7)
    return [start + timedelta(weeks=n) for n in range((last - start).days // 7 + 1)]


def _air_days_near(stated: date, published_on: date, weekday: int) -> list[date]:
    """The stated date if it is a show day, else the show days either side of it that the
    upload could belong to."""
    latest = published_on + timedelta(days=1)
    if not _close(stated, published_on):
        return []
    if stated.weekday() == weekday:
        return [stated] if stated <= latest else []
    before = latest_weekday(stated, weekday)
    candidates = {before, before + timedelta(weeks=1)}
    return [day for day in candidates if day <= latest and _close(day, published_on)]


def _typo_rank(day: date, stated: date | None, published_on: date) -> tuple[bool, int]:
    """Uploaders most often slip a day; otherwise trust the upload date."""
    slipped_a_day = stated is not None and abs((day - stated).days) <= 1
    return (not slipped_a_day, abs((published_on - day).days))


def _close(stated: date, published_on: date) -> bool:
    return -MAX_DAYS_UPLOADED_EARLY <= (published_on - stated).days <= MAX_DAYS_UPLOADED_LATE
