import json
from datetime import UTC, date, datetime
from pathlib import Path

import httpx
import pytest
import respx
from pydantic import JsonValue

from on_air.answers import Record
from on_air.domain.bands import Band
from on_air.domain.concerts import BandConcerts, concerts_file, read_concerts
from on_air.setlists.budget import BudgetSpentError, DailyBudget
from on_air.setlists.client import API, SetlistFm, create_setlistfm_client
from on_air.setlists.fetch import (
    ANSWERS,
    VERSIONS,
    Fetched,
    IncompleteFetchError,
    SetlistFile,
    Stores,
    convert_answers,
    fetch_band,
    read_versions,
)
from on_air.storage import JsonStore
from on_air.throttle import Throttle

# Invented: no real band, venue or setlist.
MBID = "00000000-0000-4000-8000-000000000001"
BAND = Band(slug="the-invented", mbid=MBID)
ROUTE = f"{API}/artist/{MBID}/setlists"
FETCHED_AT = datetime(2026, 12, 23, tzinfo=UTC)


def setlist(number: int, songs: list[JsonValue] | None = None, version: str = "v1") -> Record:
    return {
        "id": f"id-{number}",
        "versionId": version,
        "eventDate": f"{number:02d}-03-2024",
        "artist": {"mbid": MBID, "name": "The Invented"},
        "venue": {
            "id": "v1",
            "name": "Hall",
            "city": {"id": "c1", "name": "Town", "country": {"code": "HR", "name": "Croatia"}},
        },
        "tour": {"name": "Made Up Tour"},
        "sets": {"set": [{"song": songs or [{"name": "First Song"}]}]},
        "url": f"https://www.setlist.fm/setlist/the-invented/2024/{number}.html",
    }


def page(number: int, total: int, setlists: list[JsonValue]) -> Record:
    return {
        "type": "setlists",
        "itemsPerPage": 2,
        "page": number,
        "total": total,
        "setlist": setlists,
    }


CONCERTS_FILE = concerts_file(BAND.slug).filename


def stores_in(path: Path) -> Stores:
    return Stores(concerts=JsonStore(path / "concerts"), service=JsonStore(path / "service"))


async def fetch(
    stores: Stores, budget: DailyBudget | None = None, *, full: bool = False
) -> Fetched:
    budget = budget or DailyBudget(stores.service, 100)
    async with create_setlistfm_client("key", budget) as http:
        service = SetlistFm(http, Throttle(0))
        return await fetch_band(service, BAND, stores, full=full, clock=lambda: FETCHED_AT)


def pages(total: int, *contents: list[JsonValue]) -> list[httpx.Response]:
    return [
        httpx.Response(200, json=page(number, total, list(setlists)))
        for number, setlists in enumerate(contents, 1)
    ]


def asked(route: respx.Route) -> list[str]:
    return [call.request.url.params["p"] for call in route.calls]


def saved(stores: Stores) -> BandConcerts | None:
    return read_concerts(stores.concerts, BAND.slug)


def saved_ids(stores: Stores) -> list[str]:
    found = saved(stores)
    return [concert.id for concert in found.concerts] if found else []


@pytest.fixture
def fetched_once(tmp_path: Path) -> Stores:
    """Four concerts saved by an earlier fetch, newest first, from the answers an earlier
    version kept."""
    stores = stores_in(tmp_path)
    stores.service.write(
        ANSWERS,
        SetlistFile(
            fetched_at=FETCHED_AT, mbid=MBID, setlists=tuple(setlist(n) for n in (4, 3, 2, 1))
        ),
    )
    assert convert_answers(BAND, stores)
    return stores


@respx.mock
async def test_walks_every_page_and_saves_them_together(tmp_path: Path) -> None:
    route = respx.get(ROUTE).mock(
        side_effect=[
            httpx.Response(200, json=page(1, 3, [setlist(1), setlist(2)])),
            httpx.Response(200, json=page(2, 3, [setlist(3)])),
        ]
    )
    stores = stores_in(tmp_path)
    await fetch(stores)
    assert [call.request.url.params["p"] for call in route.calls] == ["1", "2"]
    request = route.calls.last.request
    assert request.headers["x-api-key"] == "key"
    assert request.headers["Accept"] == "application/json"
    found = saved(stores)
    assert found is not None
    assert found.band == "The Invented"
    assert [(c.id, c.date) for c in found.concerts] == [
        ("id-1", date(2024, 3, 1)),
        ("id-2", date(2024, 3, 2)),
        ("id-3", date(2024, 3, 3)),
    ]
    venue = found.concerts[0].venue
    assert venue is not None
    assert venue.city is not None
    assert (venue.city.name, venue.city.country) == ("Town", "HR")


@respx.mock
async def test_a_band_with_no_setlists_saves_none(tmp_path: Path) -> None:
    respx.get(ROUTE).respond(404, json={"code": 404, "status": "Not Found"})
    stores = stores_in(tmp_path)
    await fetch(stores)
    found = saved(stores)
    assert found is not None
    assert found.concerts == ()


@respx.mock
async def test_setlists_shifted_by_a_new_one_are_kept_once_and_counted_short(
    tmp_path: Path,
) -> None:
    """A setlist added mid-walk pushes one already seen onto the next page and one unseen
    out of reach; the walk notices it came up short and keeps the old file."""
    stores = stores_in(tmp_path)
    stores.concerts.write_text(CONCERTS_FILE, "old")
    respx.get(ROUTE).mock(
        side_effect=[
            httpx.Response(200, json=page(1, 3, [setlist(1), setlist(2)])),
            httpx.Response(200, json=page(2, 4, [setlist(2), setlist(3)])),
        ]
    )
    with pytest.raises(IncompleteFetchError) as error:
        await fetch(stores)
    assert (error.value.expected, error.value.found) == (4, 3)
    assert (stores.concerts.root / CONCERTS_FILE).read_text() == "old"


@respx.mock
async def test_an_answer_that_cannot_be_read_keeps_the_old_file(tmp_path: Path) -> None:
    stores = stores_in(tmp_path)
    stores.concerts.write_text(CONCERTS_FILE, "old")
    broken = {**setlist(1), "eventDate": "someday"}
    respx.get(ROUTE).respond(json=page(1, 1, [broken]))
    with pytest.raises(ValueError, match="event"):
        await fetch(stores)
    assert (stores.concerts.root / CONCERTS_FILE).read_text() == "old"


@respx.mock
async def test_a_redirect_is_not_followed(tmp_path: Path) -> None:
    respx.get(ROUTE).respond(301, headers={"Location": "https://elsewhere.example/"})
    elsewhere = respx.get("https://elsewhere.example/").respond(json={})
    with pytest.raises(httpx.HTTPStatusError):
        await fetch(stores_in(tmp_path))
    assert not elsewhere.called


@respx.mock
async def test_every_request_counts_and_a_spent_budget_sends_none(tmp_path: Path) -> None:
    route = respx.get(ROUTE).mock(
        side_effect=[
            httpx.Response(503, headers={"Retry-After": "0"}),
            httpx.Response(200, json=page(1, 3, [setlist(1), setlist(2)])),
        ]
    )
    stores = stores_in(tmp_path)
    budget = DailyBudget(stores.service, 2)
    with pytest.raises(BudgetSpentError):
        await fetch(stores, budget)
    assert route.call_count == 2
    assert budget.used == 2
    assert saved(stores) is None


def test_the_budget_counts_only_the_last_24_hours(tmp_path: Path) -> None:
    now = [0.0]
    budget = DailyBudget(JsonStore(tmp_path), 2, clock=lambda: now[0])
    budget.spend()
    now[0] = 3600
    budget.spend()
    with pytest.raises(BudgetSpentError):
        budget.spend()
    now[0] = 24 * 3600 + 1
    budget.spend()
    assert budget.used == 2


def test_the_band_files_read() -> None:
    bands = Path(__file__).parents[2] / "bands"
    for path in bands.glob("*.toml"):
        assert Band.load(path).slug == path.stem


@respx.mock
async def test_a_refresh_stops_at_the_first_page_with_nothing_new(fetched_once: Stores) -> None:
    route = respx.get(ROUTE).mock(
        side_effect=pages(5, [setlist(5), setlist(4)], [setlist(3), setlist(2)], [setlist(1)])
    )
    found = await fetch(fetched_once)
    assert asked(route) == ["1", "2"]
    assert saved_ids(fetched_once) == ["id-5", "id-4", "id-3", "id-2", "id-1"]
    assert (found.pages, found.changed) == (2, 1)


@respx.mock
async def test_a_refresh_reads_on_past_an_edited_setlist(fetched_once: Stores) -> None:
    """Edits further back than the first page with nothing new are left to `full`."""
    edited = setlist(4, [{"name": "Corrected"}], version="v2")
    route = respx.get(ROUTE).mock(
        side_effect=pages(4, [edited, setlist(3)], [setlist(2), setlist(1)])
    )
    found = await fetch(fetched_once)
    assert asked(route) == ["1", "2"]
    kept = saved(fetched_once)
    assert kept is not None
    assert [song.title for song in kept.concerts[0].songs] == ["Corrected"]
    versions = read_versions(fetched_once.service)
    assert versions is not None
    assert versions.concerts["id-4"] == "v2"
    assert found.changed == 1


@respx.mock
async def test_a_refresh_that_does_not_add_up_reads_every_page_and_drops_the_deleted(
    fetched_once: Stores,
) -> None:
    route = respx.get(ROUTE).mock(side_effect=pages(3, [setlist(4), setlist(3)], [setlist(1)]))
    await fetch(fetched_once)
    assert asked(route) == ["1", "2"]
    assert saved_ids(fetched_once) == ["id-4", "id-3", "id-1"]


@respx.mock
async def test_full_reads_every_page_even_when_nothing_changed(fetched_once: Stores) -> None:
    route = respx.get(ROUTE).mock(
        side_effect=pages(4, [setlist(4), setlist(3)], [setlist(2), setlist(1)])
    )
    found = await fetch(fetched_once, full=True)
    assert asked(route) == ["1", "2"]
    assert found.changed == 4


@respx.mock
async def test_a_walk_cut_short_goes_on_from_its_last_page(tmp_path: Path) -> None:
    contents: tuple[list[JsonValue], ...] = (
        [setlist(5), setlist(4)],
        [setlist(3), setlist(2)],
        [setlist(1)],
    )
    route = respx.get(ROUTE).mock(side_effect=pages(5, *contents))
    stores = stores_in(tmp_path)
    with pytest.raises(BudgetSpentError):
        await fetch(stores, DailyBudget(stores.service, 2))
    assert saved(stores) is None

    route.side_effect = pages(5, contents[0], [], contents[2])[0::2]
    await fetch(stores, DailyBudget(JsonStore(tmp_path / "other"), 100))
    assert asked(route) == ["1", "2", "1", "3"]
    assert saved_ids(stores) == ["id-5", "id-4", "id-3", "id-2", "id-1"]
    assert not (stores.service.root / "pages").exists()


def test_no_file_kept_names_the_service_or_an_address(fetched_once: Stores) -> None:
    """The concerts file names no service; the service's own keeps only versions, and the
    answers converted from are gone."""
    text = (fetched_once.concerts.root / CONCERTS_FILE).read_text()
    assert "setlist" not in text
    assert "versionId" not in text
    found = saved(fetched_once)
    assert found is not None
    assert [song.title for song in found.concerts[0].songs] == ["First Song"]
    assert "http" not in (fetched_once.service.root / VERSIONS.filename).read_text()
    assert sorted(path.name for path in fetched_once.service.root.iterdir()) == [VERSIONS.filename]


@respx.mock
async def test_a_refresh_reads_the_versions_an_earlier_file_kept(fetched_once: Stores) -> None:
    root = fetched_once.service.root
    (root / VERSIONS.filename).unlink()
    old = {
        "fetched_at": FETCHED_AT.isoformat(),
        "mbid": MBID,
        "concerts": {f"id-{n}": {"url": "https://x.test", "version": "v1"} for n in range(1, 5)},
    }
    (root / "sources.json").write_text(json.dumps(old))
    route = respx.get(ROUTE).mock(
        side_effect=pages(5, [setlist(5), setlist(4)], [setlist(3), setlist(2)], [setlist(1)])
    )
    await fetch(fetched_once)
    # As cheap as with its own file: it stops at the first page with nothing new.
    assert asked(route) == ["1", "2"]
    assert not (root / "sources.json").exists()
    assert (root / VERSIONS.filename).exists()


def test_answers_are_converted_once_and_only_for_their_band(tmp_path: Path) -> None:
    stores = stores_in(tmp_path)
    assert not convert_answers(BAND, stores)
    other = SetlistFile(fetched_at=FETCHED_AT, mbid="another", setlists=(setlist(1),))
    stores.service.write(ANSWERS, other)
    assert not convert_answers(BAND, stores)
    stores.service.write(ANSWERS, other.model_copy(update={"mbid": MBID}))
    assert convert_answers(BAND, stores)
    assert not convert_answers(BAND, stores)


def noted(number: int) -> Record:
    return {
        **setlist(number, [{"name": "First Song", "info": "Tour debut"}]),
        "info": "Soundcheck: Second Song",
    }


def concert_notes(stores: Stores) -> list[str | None]:
    found = saved(stores)
    return [c.note for c in found.concerts] if found else []


def song_notes(stores: Stores) -> list[str | None]:
    found = saved(stores)
    return [s.note for c in found.concerts for s in c.songs] if found else []


@respx.mock
async def test_notes_on_songs_are_kept_and_on_whole_concerts_not(fetched_once: Stores) -> None:
    respx.get(ROUTE).mock(side_effect=pages(5, [noted(5), setlist(4)], [setlist(3), setlist(2)]))
    # As a file from before concert notes were left out held them.
    earlier = saved(fetched_once)
    assert earlier
    fetched_once.concerts.write(
        concerts_file(BAND.slug),
        earlier.model_copy(
            update={"concerts": tuple(c.model_copy(update={"note": "x"}) for c in earlier.concerts)}
        ),
    )
    await fetch(fetched_once)
    assert saved_ids(fetched_once) == ["id-5", "id-4", "id-3", "id-2", "id-1"]
    assert set(concert_notes(fetched_once)) == {None}
    assert song_notes(fetched_once) == ["Tour debut", None, None, None, None]
