from datetime import UTC, date, datetime
from pathlib import Path

import httpx
import pytest
import respx
from pydantic import JsonValue

from on_air.answers import Record
from on_air.domain.bands import Band
from on_air.setlists.budget import BudgetSpentError, DailyBudget
from on_air.setlists.client import API, SetlistFm, create_setlistfm_client
from on_air.setlists.fetch import SETLISTS, IncompleteFetchError, fetch_band, read_setlists
from on_air.storage import JsonStore
from on_air.throttle import Throttle

# Invented: no real band, venue or setlist.
MBID = "00000000-0000-4000-8000-000000000001"
BAND = Band(slug="the-invented", mbid=MBID)
ROUTE = f"{API}/artist/{MBID}/setlists"
FETCHED_AT = datetime(2026, 12, 23, tzinfo=UTC)


def setlist(number: int, songs: list[JsonValue] | None = None) -> Record:
    return {
        "id": f"id-{number}",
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


async def fetch(store: JsonStore, budget: DailyBudget | None = None) -> None:
    budget = budget or DailyBudget(store, 100)
    async with create_setlistfm_client("key", budget) as http:
        await fetch_band(SetlistFm(http, Throttle(0)), BAND, store, clock=lambda: FETCHED_AT)


@respx.mock
async def test_walks_every_page_and_saves_them_together(tmp_path: Path) -> None:
    route = respx.get(ROUTE).mock(
        side_effect=[
            httpx.Response(200, json=page(1, 3, [setlist(1), setlist(2)])),
            httpx.Response(200, json=page(2, 3, [setlist(3)])),
        ]
    )
    store = JsonStore(tmp_path)
    await fetch(store)
    assert [call.request.url.params["p"] for call in route.calls] == ["1", "2"]
    request = route.calls.last.request
    assert request.headers["x-api-key"] == "key"
    assert request.headers["Accept"] == "application/json"
    saved = read_setlists(store)
    assert saved is not None
    assert [(s.id, s.event_date) for s in saved] == [
        ("id-1", date(2024, 3, 1)),
        ("id-2", date(2024, 3, 2)),
        ("id-3", date(2024, 3, 3)),
    ]
    assert saved[0].venue is not None
    assert saved[0].venue.city is not None
    assert saved[0].venue.city.name == "Town"


@respx.mock
async def test_a_band_with_no_setlists_saves_none(tmp_path: Path) -> None:
    respx.get(ROUTE).respond(404, json={"code": 404, "status": "Not Found"})
    store = JsonStore(tmp_path)
    await fetch(store)
    assert read_setlists(store) == []


@respx.mock
async def test_setlists_shifted_by_a_new_one_are_kept_once_and_counted_short(
    tmp_path: Path,
) -> None:
    """A setlist added mid-walk pushes one already seen onto the next page and one unseen
    out of reach; the walk notices it came up short and keeps the old file."""
    store = JsonStore(tmp_path)
    store.write_text(SETLISTS.filename, "old")
    respx.get(ROUTE).mock(
        side_effect=[
            httpx.Response(200, json=page(1, 3, [setlist(1), setlist(2)])),
            httpx.Response(200, json=page(2, 4, [setlist(2), setlist(3)])),
        ]
    )
    with pytest.raises(IncompleteFetchError) as error:
        await fetch(store)
    assert (error.value.expected, error.value.found) == (4, 3)
    assert (tmp_path / SETLISTS.filename).read_text() == "old"


@respx.mock
async def test_an_answer_that_cannot_be_read_keeps_the_old_file(tmp_path: Path) -> None:
    store = JsonStore(tmp_path)
    store.write_text(SETLISTS.filename, "old")
    broken = {**setlist(1), "eventDate": "someday"}
    respx.get(ROUTE).respond(json=page(1, 1, [broken]))
    with pytest.raises(ValueError, match="event"):
        await fetch(store)
    assert (tmp_path / SETLISTS.filename).read_text() == "old"


@respx.mock
async def test_a_redirect_is_not_followed(tmp_path: Path) -> None:
    respx.get(ROUTE).respond(301, headers={"Location": "https://elsewhere.example/"})
    elsewhere = respx.get("https://elsewhere.example/").respond(json={})
    with pytest.raises(httpx.HTTPStatusError):
        await fetch(JsonStore(tmp_path))
    assert not elsewhere.called


@respx.mock
async def test_every_request_counts_and_a_spent_budget_sends_none(tmp_path: Path) -> None:
    route = respx.get(ROUTE).mock(
        side_effect=[
            httpx.Response(503, headers={"Retry-After": "0"}),
            httpx.Response(200, json=page(1, 3, [setlist(1), setlist(2)])),
        ]
    )
    store = JsonStore(tmp_path)
    budget = DailyBudget(store, 2)
    with pytest.raises(BudgetSpentError):
        await fetch(store, budget)
    assert route.call_count == 2
    assert budget.used == 2
    assert read_setlists(store) is None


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
