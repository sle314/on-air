import shutil
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime

from pydantic import TypeAdapter

from on_air.answers import Record
from on_air.domain.bands import Band
from on_air.domain.models import Model
from on_air.setlists.answers import Setlist, SetlistPage
from on_air.setlists.client import SetlistFm
from on_air.storage import Artifact, JsonStore


class SetlistFile(Model):
    fetched_at: datetime
    mbid: str
    setlists: tuple[Record, ...]


SETLISTS = Artifact("setlists.json", TypeAdapter(SetlistFile))
# Pages of a walk not finished yet, kept so the next run goes on from where it stopped.
PAGES_DIR = "pages"
_PAGE = TypeAdapter(SetlistPage)


class IncompleteFetchError(Exception):
    """A walk through the pages that didn't find every setlist the service said it has."""

    def __init__(self, expected: int, found: int) -> None:
        super().__init__(f"setlist.fm said {expected} setlists, the pages held {found}")
        self.expected = expected
        self.found = found


@dataclass(frozen=True, slots=True)
class Fetched:
    saved: SetlistFile
    pages: int
    # Setlists new since the last fetch, or edited since.
    changed: int


async def fetch_band(
    service: SetlistFm,
    band: Band,
    store: JsonStore,
    *,
    full: bool = False,
    clock: Callable[[], datetime] = lambda: datetime.now(UTC),
) -> Fetched:
    """The band's setlists, newest first, saved over the last fetch only when complete, so a
    walk cut short never loses concerts already saved.

    A refresh stops at the first page whose setlists are all saved already, unedited, once
    those saved make up the total the service gives; else, and with `full`, it reads every
    page, which also finds setlists deleted or edited further back. Each page is kept as it
    comes, so a run stopped halfway goes on from there."""
    known = {} if full else _saved(store, band)
    versions = {id_: Setlist.model_validate(raw).version_id for id_, raw in known.items()}
    found: dict[str, Record] = {}
    total = 0
    number = 1
    stopped_early = False
    while page := await _page(service, band, store, number):
        total = page.total
        unchanged = bool(page.setlists)
        for raw in page.setlists:
            setlist = Setlist.model_validate(raw)
            found.setdefault(setlist.id, raw)
            unchanged = unchanged and _same(versions, setlist)
        if not page.setlists or number * page.items_per_page >= page.total:
            break
        if unchanged and len(_merged(found, known)) == total:
            stopped_early = True
            break
        number += 1
    # Once every page is read, a saved setlist no page held has been deleted.
    setlists = _merged(found, known) if stopped_early else found
    # Kept pages that don't add up are no use to the next run either.
    shutil.rmtree(store.root / PAGES_DIR, ignore_errors=True)
    if len(setlists) != total:
        raise IncompleteFetchError(total, len(setlists))
    saved = SetlistFile(fetched_at=clock(), mbid=band.mbid, setlists=tuple(setlists.values()))
    store.write(SETLISTS, saved)
    changed = sum(not _same(versions, Setlist.model_validate(raw)) for raw in found.values())
    return Fetched(saved, number, changed)


def read_setlists(store: JsonStore) -> list[Setlist] | None:
    """A band's saved setlists, or None when it was never fetched."""
    saved = store.read(SETLISTS)
    return None if saved is None else [Setlist.model_validate(raw) for raw in saved.setlists]


async def _page(
    service: SetlistFm, band: Band, store: JsonStore, number: int
) -> SetlistPage | None:
    # The first page is always asked again: setlists added since push the rest down, so
    # kept later pages repeat some, which count once, and miss none.
    kept = Artifact(f"{PAGES_DIR}/{number}.json", _PAGE)
    if number > 1 and (page := store.read_cache(kept)):
        return page
    page = await service.setlists(band.mbid, number)
    if page is not None:
        # Read now, so an answer the loader couldn't read fails here and keeps the old file.
        for raw in page.setlists:
            Setlist.model_validate(raw)
        store.write(kept, page)
    return page


def _saved(store: JsonStore, band: Band) -> dict[str, Record]:
    # A damaged file only costs reading every page; it is set aside, not overwritten.
    saved = store.read_cache(SETLISTS)
    if saved is None or saved.mbid != band.mbid:
        return {}
    return {Setlist.model_validate(raw).id: raw for raw in saved.setlists}


def _same(versions: dict[str, str | None], setlist: Setlist) -> bool:
    """Saved already, and not edited since."""
    return setlist.id in versions and versions[setlist.id] == setlist.version_id


def _merged(found: dict[str, Record], known: dict[str, Record]) -> dict[str, Record]:
    """Newest first: what the pages held, then the saved setlists further back."""
    return found | {id_: raw for id_, raw in known.items() if id_ not in found}
