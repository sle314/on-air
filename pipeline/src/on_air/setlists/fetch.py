from collections.abc import Callable
from datetime import UTC, datetime

from pydantic import TypeAdapter

from on_air.answers import Record
from on_air.domain.bands import Band
from on_air.domain.models import Model
from on_air.setlists.answers import Setlist
from on_air.setlists.client import SetlistFm
from on_air.storage import Artifact, JsonStore


class SetlistFile(Model):
    fetched_at: datetime
    mbid: str
    setlists: tuple[Record, ...]


SETLISTS = Artifact("setlists.json", TypeAdapter(SetlistFile))


class IncompleteFetchError(Exception):
    """A walk through the pages that didn't find every setlist the service said it has."""

    def __init__(self, expected: int, found: int) -> None:
        super().__init__(f"setlist.fm said {expected} setlists, the pages held {found}")
        self.expected = expected
        self.found = found


async def fetch_band(
    service: SetlistFm,
    band: Band,
    store: JsonStore,
    *,
    clock: Callable[[], datetime] = lambda: datetime.now(UTC),
) -> SetlistFile:
    """Every setlist of the band, saved over the last fetch only when complete, so a walk cut
    short, or shifted by setlists added meanwhile, never loses concerts already saved."""
    found: dict[str, Record] = {}
    total = 0
    page_number = 1
    while page := await service.setlists(band.mbid, page_number):
        total = page.total
        for raw in page.setlists:
            # Read now, so an answer the loader couldn't read fails here and keeps the old file.
            found.setdefault(Setlist.model_validate(raw).id, raw)
        if not page.setlists or page_number * page.items_per_page >= page.total:
            break
        page_number += 1
    if len(found) != total:
        raise IncompleteFetchError(total, len(found))
    fetched = SetlistFile(fetched_at=clock(), mbid=band.mbid, setlists=tuple(found.values()))
    store.write(SETLISTS, fetched)
    return fetched


def read_setlists(store: JsonStore) -> list[Setlist] | None:
    """A band's saved setlists, or None when it was never fetched."""
    saved = store.read(SETLISTS)
    return None if saved is None else [Setlist.model_validate(raw) for raw in saved.setlists]
