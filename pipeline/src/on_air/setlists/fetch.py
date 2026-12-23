import shutil
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime

from pydantic import TypeAdapter

from on_air.answers import Record
from on_air.domain.bands import Band
from on_air.domain.concerts import BandConcerts, Concert, concerts_file
from on_air.domain.models import Model
from on_air.setlists.answers import Setlist, SetlistPage
from on_air.setlists.client import SetlistFm
from on_air.setlists.convert import concert_of
from on_air.storage import Artifact, JsonStore


class Source(Model):
    """Where a concert was listed, and which edit of it was read."""

    url: str
    version: str | None = None


class SourceFile(Model):
    """Where each of a band's concerts came from, kept apart from the concerts themselves."""

    fetched_at: datetime
    mbid: str
    concerts: dict[str, Source]


SOURCES = Artifact("sources.json", TypeAdapter(SourceFile))
# Pages of a walk not finished yet, kept so the next run goes on from where it stopped.
PAGES_DIR = "pages"
_PAGE = TypeAdapter(SetlistPage)


class SetlistFile(Model):
    """The service's answers as an earlier version kept them, read once to convert."""

    fetched_at: datetime
    mbid: str
    setlists: tuple[Record, ...]


ANSWERS = Artifact("setlists.json", TypeAdapter(SetlistFile))


class IncompleteFetchError(Exception):
    """A walk through the pages that didn't find every setlist the service said it has."""

    def __init__(self, expected: int, found: int) -> None:
        super().__init__(f"setlist.fm said {expected} setlists, the pages held {found}")
        self.expected = expected
        self.found = found


@dataclass(frozen=True, slots=True)
class Stores:
    """Where a band's concerts go, and where the service's own files about them go."""

    concerts: JsonStore
    service: JsonStore


@dataclass(frozen=True, slots=True)
class Fetched:
    saved: BandConcerts
    pages: int
    # Concerts new since the last fetch, or edited since.
    changed: int


type Listed = tuple[Concert, Source]


async def fetch_band(
    service: SetlistFm,
    band: Band,
    stores: Stores,
    *,
    full: bool = False,
    clock: Callable[[], datetime] = lambda: datetime.now(UTC),
) -> Fetched:
    """The band's concerts, newest first, saved over the last fetch only when complete, so a
    walk cut short never loses concerts already saved.

    A refresh stops at the first page whose setlists are all saved already, unedited, once
    those saved make up the total the service gives; else, and with `full`, it reads every
    page, which also finds setlists deleted or edited further back. Each page is kept as it
    comes, so a run stopped halfway goes on from there."""
    convert_answers(band, stores)
    saved = stores.concerts.read_cache(concerts_file(band.slug))
    known = {} if full else _known(band, stores, saved)
    found: dict[str, Listed] = {}
    name = saved.band if saved else band.slug
    total = 0
    number = 1
    stopped_early = False
    while page := await _page(service, band, stores.service, number):
        total = page.total
        unchanged = bool(page.setlists)
        for raw in page.setlists:
            setlist = Setlist.model_validate(raw)
            if not found:
                name = setlist.artist.name
            found.setdefault(setlist.id, _listed(setlist))
            unchanged = unchanged and _same(known, found[setlist.id])
        if not page.setlists or number * page.items_per_page >= page.total:
            break
        if unchanged and len(_merged(found, known)) == total:
            stopped_early = True
            break
        number += 1
    # Once every page is read, a saved concert no page held has been deleted.
    listed = _merged(found, known) if stopped_early else found
    # Kept pages that don't add up are no use to the next run either.
    shutil.rmtree(stores.service.root / PAGES_DIR, ignore_errors=True)
    if len(listed) != total:
        raise IncompleteFetchError(total, len(listed))
    written = _write(band, stores, name, listed, clock())
    changed = sum(not _same(known, each) for each in found.values())
    return Fetched(written, number, changed)


def read_concerts(store: JsonStore, slug: str) -> BandConcerts | None:
    """A band's saved concerts, or None when it was never fetched."""
    return store.read(concerts_file(slug))


def read_sources(store: JsonStore) -> SourceFile | None:
    return store.read(SOURCES)


def convert_answers(band: Band, stores: Stores) -> bool:
    """Saves the answers an earlier version kept as concerts, when none are saved yet; asks the
    service nothing. Whether it did."""
    if stores.concerts.read_cache(concerts_file(band.slug)) is not None:
        return False
    answers = stores.service.read_cache(ANSWERS)
    if answers is None or answers.mbid != band.mbid:
        return False
    setlists = [Setlist.model_validate(raw) for raw in answers.setlists]
    name = setlists[0].artist.name if setlists else band.slug
    listed = {setlist.id: _listed(setlist) for setlist in setlists}
    _write(band, stores, name, listed, answers.fetched_at)
    return True


def _listed(setlist: Setlist) -> Listed:
    return concert_of(setlist), Source(url=setlist.url, version=setlist.version_id)


def _write(
    band: Band, stores: Stores, name: str, listed: dict[str, Listed], at: datetime
) -> BandConcerts:
    concerts = BandConcerts(
        band=name,
        mbid=band.mbid,
        synced_at=at,
        concerts=tuple(concert for concert, _ in listed.values()),
    )
    sources = SourceFile(
        fetched_at=at,
        mbid=band.mbid,
        concerts={concert.id: source for concert, source in listed.values()},
    )
    # The sources first: concerts without them would be loaded without their links.
    stores.service.write(SOURCES, sources)
    stores.concerts.write(concerts_file(band.slug), concerts)
    return concerts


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


def _known(band: Band, stores: Stores, saved: BandConcerts | None) -> dict[str, Listed]:
    # A damaged file only costs reading every page; it is set aside, not overwritten.
    sources = stores.service.read_cache(SOURCES)
    if saved is None or sources is None or saved.mbid != band.mbid:
        return {}
    return {
        concert.id: (concert, sources.concerts[concert.id])
        for concert in saved.concerts
        if concert.id in sources.concerts
    }


def _same(known: dict[str, Listed], listed: Listed) -> bool:
    """Saved already, and not edited since."""
    concert, source = listed
    return concert.id in known and known[concert.id][1].version == source.version


def _merged(found: dict[str, Listed], known: dict[str, Listed]) -> dict[str, Listed]:
    """Newest first: what the pages held, then the saved concerts further back."""
    return found | {id_: each for id_, each in known.items() if id_ not in found}
