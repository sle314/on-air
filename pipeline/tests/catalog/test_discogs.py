from collections.abc import Mapping, Sequence
from collections.abc import Set as AbstractSet

import httpx
import pytest
import respx

from on_air.answers import Record
from on_air.catalog.credits import Credit
from on_air.catalog.discogs import API, Discogs, artist_id
from on_air.catalog.discogs_artists import DiscogsArtists
from on_air.catalog.facts import ArtistFacts, FactSources, gather_facts
from on_air.catalog.wikimedia import WIKIDATA_SPARQL, Wikimedia
from on_air.domain.models import Track
from on_air.storage import DISCOGS_ITEMS, JsonStore
from on_air.throttle import Throttle
from tests.factories import track
from tests.fakes import NoFacts

ENTITY = "http://www.wikidata.org/entity/"


def credit(found: int, name: str, anv: str = "") -> Record:
    return {"id": found, "name": name, "anv": anv}


@pytest.mark.parametrize(
    ("credited", "found"),
    [
        # Discogs numbers its namesakes; the name a release writes them under counts too.
        ([credit(1, "KIM (15)", anv="KIM Band"), credit(2, "Zdenka Kovačiček")], 1),
        ([credit(1, "Kim Band (2)")], 1),
        # Two artists of that name on the releases found: unsure.
        ([credit(1, "Kim Band"), credit(3, "Kim Band (3)")], None),
        ([credit(2, "Zdenka Kovačiček")], None),
    ],
)
def test_the_artist_is_the_one_the_releases_credit_under_their_name(
    credited: list[Record], found: int | None
) -> None:
    assert artist_id("Kim Band", credited) == found


@respx.mock
async def test_asks_discogs_with_the_token_and_wikidata_by_discogs_id() -> None:
    search = respx.get(f"{API}/database/search").respond(
        json={"results": [{"id": 10}, {"id": 11}, {"id": 12}, {"id": 13}]}
    )
    respx.get(f"{API}/releases/10").respond(
        json={"artists": [credit(1, "KIM (15)")], "tracklist": [{"artists": [credit(2, "Guest")]}]}
    )
    respx.get(f"{API}/releases/11").respond(404)
    rows = [
        {"item": {"value": f"{ENTITY}Q1"}, "discogs": {"value": "1"}},
        {"item": {"value": f"{ENTITY}Q2"}, "discogs": {"value": "2"}},
        {"item": {"value": f"{ENTITY}Q3"}, "discogs": {"value": "2"}},
    ]
    sparql = respx.get(WIKIDATA_SPARQL).respond(json={"results": {"bindings": rows}})
    async with httpx.AsyncClient(headers={"Authorization": "Discogs token=t"}) as http:
        discogs = Discogs(http, Throttle(0))
        assert await discogs.releases("Kim Band", "Frka") == [10, 11, 12]
        assert await discogs.release_artists(10) == [credit(1, "KIM (15)"), credit(2, "Guest")]
        assert await discogs.release_artists(11) is None
        items = await Wikimedia(http, Throttle(0)).items_of_discogs(["1", "2", '1" } ?x ?y {'])
    params = search.calls.last.request.url.params
    assert (params["artist"], params["track"], params["type"]) == ("Kim Band", "Frka", "release")
    assert items == {"1": "Q1", "2": None}
    assert 'VALUES ?discogs { "1" "2" }' in sparql.calls.last.request.url.params["query"]


class Lookups:
    """Discogs and Wikidata answers, recording what was asked."""

    def __init__(self, *, failing: bool = False) -> None:
        self.failing = failing
        self.asked: list[object] = []

    async def releases(self, artist: str, title: str) -> list[int]:
        self.asked.append((artist, title))
        if self.failing:
            raise httpx.ConnectError(artist)
        return {"Frka": [10], "Naivke": [20]}.get(title, [])

    async def release_artists(self, release_id: int) -> list[Record] | None:
        self.asked.append(release_id)
        return {10: [credit(1, "KIM (15)", anv="Grupa Kim")], 20: [credit(5, "Other")]}.get(
            release_id
        )

    async def items_of_discogs(self, discogs_ids: Sequence[str]) -> dict[str, str | None]:
        self.asked.append(list(discogs_ids))
        return {found: "Q1" if found == "1" else None for found in discogs_ids}


async def test_finds_an_unknown_artist_through_a_song_and_asks_each_thing_once(tmp_path) -> None:
    store = JsonStore(tmp_path)
    lookups = Lookups()
    songs = {"Grupa Kim": ["Frka"], "Somebody": ["Naivke"]}
    found = await DiscogsArtists(store, lookups, lookups).artist_items(songs)
    assert found == {"grupa kim": "Q1"}
    assert lookups.asked == [("Grupa Kim", "Frka"), 10, ("Somebody", "Naivke"), 20, ["1"]]
    assert store.read(DISCOGS_ITEMS) == {"1": "Q1"}
    again = Lookups()
    assert await DiscogsArtists(store, again, again).artist_items(songs) == found
    assert again.asked == []
    assert await DiscogsArtists(store, None, None).artist_items(songs) == found


async def test_stops_asking_once_discogs_keeps_failing(
    tmp_path, caplog: pytest.LogCaptureFixture
) -> None:
    refusing = Lookups(failing=True)
    names = {f"Artist {n}": ["Frka"] for n in range(5)}
    source = DiscogsArtists(JsonStore(tmp_path), refusing, refusing)
    assert await source.artist_items(names) == {}
    assert not source.complete
    assert len(refusing.asked) == 3
    assert {r.message for r in caplog.records} == {"discogs_lookup_skipped"}


class Items:
    complete = True

    def __init__(self) -> None:
        self.asked: dict[str, list[str]] = {}

    async def artist_items(self, songs: Mapping[str, Sequence[str]]) -> dict[str, str]:
        self.asked = {name: list(titles) for name, titles in songs.items()}
        return {"grupa kim": "Q1"}


async def test_only_artists_no_other_source_knows_are_looked_up_and_then_placed() -> None:
    def credits_of(song: Track, _acts: AbstractSet[str]) -> list[Credit]:
        return [Credit(f"name:{song.artist}", song.artist)]

    others, items = NoFacts(), Items()
    sources = FactSources(
        songs=others, artists=others, images=others, countries=others, items=items
    )
    played = [track("1", "Grupa Kim", "Frka"), track("2", "Grupa Kim", "Bikini")]
    await gather_facts(played, credits_of, sources, ["The Band"])
    # A band known only from its concerts has no song here to find it by.
    assert items.asked == {"Grupa Kim": ["Bikini", "Frka"]}
    assert others.placed == [ArtistFacts(name="Grupa Kim", ids={"wikidata": "Q1"})]
