from collections.abc import Sequence

import httpx
import pytest
import respx

from on_air.answers import Record
from on_air.catalog.facts import ArtistFacts
from on_air.catalog.wikidata_countries import WikidataCountries, state_today
from on_air.catalog.wikimedia import WIKIDATA_SPARQL, Wikimedia
from on_air.storage import WIKIDATA_PLACES, JsonStore
from on_air.throttle import Throttle

ENTITY = "http://www.wikidata.org/entity/"
PROPERTY = "http://www.wikidata.org/prop/direct/"


def place(via: str, code: str) -> Record:
    return {"via": via, "code": code}


@pytest.mark.parametrize(
    ("places", "state"),
    [
        # A band's country of origin.
        ([place("P495", "RS")], "RS"),
        # Its own country outranks where it formed.
        ([place("P740", "RS"), place("P495", "HR")], "HR"),
        # Only where it formed: Laki pingvini, filed under Yugoslavia alone, formed in Belgrade.
        ([place("P740", "RS")], "RS"),
        # A person born somewhere, with no citizenship given.
        ([place("P19", "ZA")], "ZA"),
        # Two citizenships: unsure, and where they were born doesn't settle it.
        ([place("P27", "HR"), place("P27", "RS"), place("P19", "HR")], None),
        # Two places it began: unsure.
        ([place("P740", "HR"), place("P19", "RS")], None),
        # A state that is gone counts as none.
        ([place("P495", "YU"), place("P740", "RS")], "RS"),
        ([place("P31", "HR")], None),
        ([], None),
    ],
)
def test_takes_one_state_today_or_none(places: list[Record], state: str | None) -> None:
    assert state_today(places) == state


class Lookups:
    def __init__(self, known: dict[str, list[Record]]) -> None:
        self.known = known
        self.asked: list[list[str]] = []

    async def places(self, items: Sequence[str]) -> dict[str, list[Record]]:
        self.asked.append(list(items))
        return {item: self.known.get(item, []) for item in items}


def artist(item: str | None, country: str | None = None) -> ArtistFacts:
    ids = {"musicbrainz": f"mb-{item}"} | ({"wikidata": item} if item else {})
    return ArtistFacts(name="Someone", ids=ids, country=country)


async def test_asks_only_about_artists_with_no_country_until_one_state_is_found(tmp_path) -> None:
    store = JsonStore(tmp_path)
    lookups = Lookups({"Q1": [place("P495", "RS")], "Q2": [place("P27", "HR")]})
    artists = [artist("Q1"), artist("Q2", country="SI"), artist("Q3"), artist(None)]
    found = await WikidataCountries(store, lookups).artist_countries(artists)
    assert found == {"wikidata:Q1": "RS"}
    assert lookups.asked == [["Q1", "Q3"]]
    assert store.read(WIKIDATA_PLACES) == {"Q1": [place("P495", "RS")], "Q3": []}
    # Q3 had nothing yet, so it is asked again; Q1's state stands.
    later = Lookups({"Q3": [place("P27", "SI")]})
    found = await WikidataCountries(store, later).artist_countries(artists)
    assert found == {"wikidata:Q1": "RS", "wikidata:Q3": "SI"}
    assert later.asked == [["Q3"]]
    again = Lookups({})
    assert await WikidataCountries(store, again).artist_countries(artists) == found
    assert again.asked == []
    assert await WikidataCountries(store, None).artist_countries(artists) == found


async def test_a_failed_query_is_not_saved_and_is_asked_again(
    tmp_path, caplog: pytest.LogCaptureFixture
) -> None:
    class Refusing(Lookups):
        async def places(self, items: Sequence[str]) -> dict[str, list[Record]]:
            raise httpx.ConnectError(", ".join(items))

    store = JsonStore(tmp_path)
    refused = WikidataCountries(store, Refusing({}))
    assert await refused.artist_countries([artist("Q1")]) == {}
    assert not refused.complete
    assert store.read(WIKIDATA_PLACES) is None
    assert [r.message for r in caplog.records] == ["wikidata_places_skipped"]
    lookups = Lookups({"Q1": [place("P495", "RS")]})
    assert await WikidataCountries(store, lookups).artist_countries([artist("Q1")]) == {
        "wikidata:Q1": "RS"
    }


@respx.mock
async def test_asks_wikidata_for_many_items_at_once() -> None:
    def row(item: str, via: str, code: str) -> dict[str, dict[str, str]]:
        return {
            "item": {"value": f"{ENTITY}{item}"},
            "via": {"value": f"{PROPERTY}{via}"},
            "code": {"value": code},
        }

    rows = [row("Q1", "P740", "RS"), row("Q1", "P495", "RS"), row("Q1", "P495", "RS")]
    sparql = respx.get(WIKIDATA_SPARQL).respond(json={"results": {"bindings": rows}})
    async with httpx.AsyncClient() as http:
        places = await Wikimedia(http, Throttle(0)).places(["Q1", "Q2", "Q1 } ?x ?y {"])
    assert places == {"Q1": [place("P495", "RS"), place("P740", "RS")], "Q2": []}
    assert "VALUES ?item { wd:Q1 wd:Q2 }" in sparql.calls.last.request.url.params["query"]
