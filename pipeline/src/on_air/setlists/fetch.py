import shutil
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime

from pydantic import TypeAdapter

from on_air.answers import Record
from on_air.domain.bands import Band
from on_air.domain.concerts import BandConcerts, Concert, concerts_file, without_concert_notes
from on_air.domain.models import Model
from on_air.setlists.answers import Setlist, SetlistPage
from on_air.setlists.client import SetlistFm
from on_air.setlists.convert import concert_of
from on_air.storage import Artifact, JsonStore


class VersionFile(Model):
    """Which edit of each of a band's setlists was read, so a refresh can stop at the first
    page with nothing new; the concerts themselves never need it."""

    fetched_at: datetime
    mbid: str
    # The setlist's version id, or None when the service gave none.
    concerts: dict[str, str | None]


VERSIONS = Artifact("versions.json", TypeAdapter(VersionFile))


class _Source(Model):
    version: str | None = None


class _SourceFile(Model):
    fetched_at: datetime
    mbid: str
    concerts: dict[str, _Source]


# An earlier version's file, which also held each setlist's address: read once for its
# versions, then replaced by VERSIONS.
_SOURCES = Artifact("sources.json", TypeAdapter(_SourceFile))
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


# A concert, and the version of the setlist it was read from.
type Listed = tuple[Concert, str | None]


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


def read_versions(store: JsonStore) -> VersionFile | None:
    return store.read(VERSIONS)


def convert_answers(band: Band, stores: Stores) -> bool:
    """Saves the answers an earlier version kept as concerts, when none are saved yet, then
    deletes them: they hold the service's addresses, which nothing keeps. Asks the service
    nothing. Whether it did."""
    if stores.concerts.read_cache(concerts_file(band.slug)) is not None:
        return False
    answers = stores.service.read_cache(ANSWERS)
    if answers is None or answers.mbid != band.mbid:
        return False
    setlists = [Setlist.model_validate(raw) for raw in answers.setlists]
    name = setlists[0].artist.name if setlists else band.slug
    listed = {setlist.id: _listed(setlist) for setlist in setlists}
    _write(band, stores, name, listed, answers.fetched_at)
    (stores.service.root / ANSWERS.filename).unlink()
    return True


def _listed(setlist: Setlist) -> Listed:
    return concert_of(setlist), setlist.version_id


def _write(
    band: Band, stores: Stores, name: str, listed: dict[str, Listed], at: datetime
) -> BandConcerts:
    concerts = BandConcerts(
        band=name,
        mbid=band.mbid,
        synced_at=at,
        concerts=tuple(concert for concert, _ in listed.values()),
    )
    versions = VersionFile(
        fetched_at=at,
        mbid=band.mbid,
        concerts={concert.id: version for concert, version in listed.values()},
    )
    stores.concerts.write(concerts_file(band.slug), concerts)
    stores.service.write(VERSIONS, versions)
    (stores.service.root / _SOURCES.filename).unlink(missing_ok=True)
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
    versions = stores.service.read_cache(VERSIONS) or _versions_of_sources(stores.service)
    if saved is None or versions is None or saved.mbid != band.mbid:
        return {}
    # A file from before concert notes were left out loses them as it is written again.
    return {
        concert.id: (concert, versions.concerts[concert.id])
        for concert in without_concert_notes(saved).concerts
        if concert.id in versions.concerts
    }


def _versions_of_sources(store: JsonStore) -> VersionFile | None:
    old = store.read_cache(_SOURCES)
    if old is None:
        return None
    concerts = {id_: source.version for id_, source in old.concerts.items()}
    return VersionFile(fetched_at=old.fetched_at, mbid=old.mbid, concerts=concerts)


def _same(known: dict[str, Listed], listed: Listed) -> bool:
    """Saved already, and not edited since."""
    concert, version = listed
    return concert.id in known and known[concert.id][1] == version


def _merged(found: dict[str, Listed], known: dict[str, Listed]) -> dict[str, Listed]:
    """Newest first: what the pages held, then the saved concerts further back."""
    return found | {id_: each for id_, each in known.items() if id_ not in found}
