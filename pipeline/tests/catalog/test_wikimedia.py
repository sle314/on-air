from collections.abc import Sequence

import httpx
import pytest
import respx

from on_air.catalog import wikimedia
from on_air.catalog.facts import ArtistFacts
from on_air.catalog.wikimedia import (
    COMMONS_API,
    WIKIDATA_SPARQL,
    Record,
    Wikimedia,
    WikimediaImages,
)
from on_air.storage import WIKIDATA_PORTRAITS, WIKIMEDIA_FILES, JsonStore
from on_air.throttle import Throttle
from tests.factories import IMAGE
from tests.fakes import FakeClock

FILE = "Balasevic 2009.jpg"


def file_page(name: str = FILE) -> Record:
    return {
        "title": f"File:{name}",
        "imageinfo": [
            {
                "url": "https://upload.wikimedia.org/full.jpg",
                "thumburl": "https://upload.wikimedia.org/400px.jpg",
                "descriptionurl": "https://commons.wikimedia.org/wiki/File:Balasevic_2009.jpg",
                "extmetadata": {
                    "Artist": {
                        "value": '<a href="//commons.wikimedia.org/wiki/User:X">Ana &amp; Bo</a>'
                    },
                    "LicenseShortName": {"value": "CC BY-SA 3.0"},
                    "LicenseUrl": {"value": "https://creativecommons.org/licenses/by-sa/3.0"},
                },
            }
        ],
    }


class FakeWikimedia:
    def __init__(self) -> None:
        self.asked: list[list[str]] = []

    async def portraits(self, items: Sequence[str]) -> dict[str, str | None]:
        self.asked.append(list(items))
        return {item: FILE if item == "Q1" else None for item in items}

    async def logos(self, items: Sequence[str]) -> dict[str, str | None]:
        return dict.fromkeys(items)

    async def files(self, names: Sequence[str]) -> dict[str, Record | None]:
        self.asked.append(list(names))
        return {name: file_page(name) for name in names}


def photos_only(request: httpx.Request) -> httpx.Response:
    """Wikidata's answer: Q1's photo, and no logo for anyone."""
    entity = "http://www.wikidata.org/entity/"
    path = "http://commons.wikimedia.org/wiki/Special:FilePath/"
    if "P154" in request.url.params["query"]:
        return httpx.Response(200, json={"results": {"bindings": []}})
    row = {"item": {"value": f"{entity}Q1"}, "value": {"value": f"{path}{FILE}"}}
    return httpx.Response(200, json={"results": {"bindings": [row]}})


def artist(*items: str) -> ArtistFacts:
    ids = {"musicbrainz": f"mb-{'-'.join(items)}"} | ({"wikidata": items[0]} if items else {})
    return ArtistFacts(name="Someone", ids=ids)


async def test_finds_each_photo_once_with_its_credit(tmp_path) -> None:
    store = JsonStore(tmp_path)
    lookups = FakeWikimedia()
    artists = [artist("Q1"), artist("Q2"), artist()]
    images = await WikimediaImages(store, lookups).artist_images(artists)
    assert images == {"wikidata:Q1": IMAGE}
    assert lookups.asked == [["Q1", "Q2"], [FILE]]
    again = FakeWikimedia()
    assert await WikimediaImages(store, again).artist_images(artists) == images
    assert again.asked == []
    assert await WikimediaImages(store, None).artist_images(artists) == images


@respx.mock
async def test_asks_about_many_artists_and_files_at_once() -> None:
    entity = "http://www.wikidata.org/entity/"
    path = "http://commons.wikimedia.org/wiki/Special:FilePath/"
    sparql = respx.get(WIKIDATA_SPARQL).respond(
        json={
            "results": {
                "bindings": [
                    {"item": {"value": f"{entity}Q1"}, "value": {"value": f"{path}Zz.jpg"}},
                    {
                        "item": {"value": f"{entity}Q1"},
                        "value": {"value": f"{path}Balasevic%202009.jpg"},
                    },
                ]
            }
        }
    )
    commons = respx.get(COMMONS_API).respond(
        json={
            "query": {
                "normalized": [{"from": "File:Balasevic_2009.jpg", "to": f"File:{FILE}"}],
                "pages": [file_page(), {"title": "File:Gone.jpg", "missing": True}],
            }
        }
    )
    async with httpx.AsyncClient() as http:
        wikimedia = Wikimedia(http, Throttle(0))
        portraits = await wikimedia.portraits(["Q1", "Q2", "Q1 } ?x ?y {"])
        files = await wikimedia.files(["Balasevic_2009.jpg", "Gone.jpg"])
    assert portraits == {"Q1": FILE, "Q2": None}
    assert "VALUES ?item { wd:Q1 wd:Q2 }" in sparql.calls.last.request.url.params["query"]
    assert files == {"Balasevic_2009.jpg": file_page(), "Gone.jpg": None}
    titles = commons.calls.last.request.url.params["titles"]
    assert titles == "File:Balasevic_2009.jpg|File:Gone.jpg"
    assert commons.calls.last.request.headers["User-Agent"].startswith("on-air/")


async def test_a_logo_on_commons_is_chosen_over_a_photo(tmp_path) -> None:
    class WithLogo(FakeWikimedia):
        async def logos(self, items: Sequence[str]) -> dict[str, str | None]:
            return {item: "Logo.svg" if item == "Q1" else None for item in items}

    lookups = WithLogo()
    images = await WikimediaImages(JsonStore(tmp_path), lookups).artist_images([artist("Q1")])
    assert images["wikidata:Q1"].kind == "logo"
    assert lookups.asked == [["Q1"], [FILE, "Logo.svg"]]


async def test_a_refused_batch_keeps_what_came_before_and_is_asked_again(tmp_path) -> None:
    class Refusing(FakeWikimedia):
        async def files(self, names: Sequence[str]) -> dict[str, Record | None]:
            raise httpx.ConnectError(", ".join(names))

    store = JsonStore(tmp_path)
    refused = WikimediaImages(store, Refusing())
    assert await refused.artist_images([artist("Q1")]) == {}
    assert not refused.complete
    lookups = FakeWikimedia()
    images = await WikimediaImages(store, lookups).artist_images([artist("Q1")])
    assert (images, lookups.asked) == ({"wikidata:Q1": IMAGE}, [[FILE]])


@respx.mock
async def test_a_refusal_in_a_normal_reply_is_not_saved_as_no_photo(tmp_path) -> None:
    respx.get(WIKIDATA_SPARQL).mock(side_effect=photos_only)
    commons = respx.get(COMMONS_API).mock(
        side_effect=[
            httpx.Response(200, json={"error": {"code": "ratelimited"}}),
            httpx.Response(200, json={"query": {"pages": [file_page()]}}),
        ]
    )
    store = JsonStore(tmp_path)
    throttle = Throttle(0)
    async with httpx.AsyncClient() as http:
        images = WikimediaImages(store, Wikimedia(http, throttle))
        assert await images.artist_images([artist("Q1")]) == {}
        assert throttle.interval_s > 0
        assert await images.artist_images([artist("Q1")]) == {"wikidata:Q1": IMAGE}
    assert commons.call_count == 2


async def test_a_failed_portraits_query_is_not_saved_and_is_asked_again(
    tmp_path, caplog: pytest.LogCaptureFixture
) -> None:
    class Refusing(FakeWikimedia):
        async def portraits(self, items: Sequence[str]) -> dict[str, str | None]:
            raise httpx.ConnectError(", ".join(items))

    store = JsonStore(tmp_path)
    assert await WikimediaImages(store, Refusing()).artist_images([artist("Q1")]) == {}
    assert store.read(WIKIDATA_PORTRAITS) is None
    assert [r.message for r in caplog.records] == ["wikimedia_lookup_skipped"]
    lookups = FakeWikimedia()
    images = await WikimediaImages(store, lookups).artist_images([artist("Q1")])
    assert (images, lookups.asked) == ({"wikidata:Q1": IMAGE}, [["Q1"], [FILE]])


async def test_items_and_files_are_asked_about_in_batches(
    tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(wikimedia, "ITEMS_PER_QUERY", 2)
    monkeypatch.setattr(wikimedia, "FILES_PER_QUERY", 2)

    class EveryonePictured(FakeWikimedia):
        async def portraits(self, items: Sequence[str]) -> dict[str, str | None]:
            self.asked.append(list(items))
            return {item: f"{item}.jpg" for item in items}

    lookups = EveryonePictured()
    artists = [artist(f"Q{n}") for n in range(1, 6)]
    images = await WikimediaImages(JsonStore(tmp_path), lookups).artist_images(artists)
    assert len(images) == 5
    assert lookups.asked == [
        ["Q1", "Q2"],
        ["Q3", "Q4"],
        ["Q5"],
        ["Q1.jpg", "Q2.jpg"],
        ["Q3.jpg", "Q4.jpg"],
        ["Q5.jpg"],
    ]


@respx.mock
@pytest.mark.parametrize(("status", "slept"), [(429, [2.0, 4.0]), (500, [])])
async def test_only_a_rate_limit_slows_the_pace(status: int, slept: list[float]) -> None:
    respx.get(WIKIDATA_SPARQL).respond(status)
    clock = FakeClock()
    async with httpx.AsyncClient() as http:
        with pytest.raises(httpx.HTTPStatusError):
            await Wikimedia(http, clock.throttle()).portraits(["Q1"])
    assert clock.slept == slept


async def test_a_damaged_file_costs_only_its_own_answers(tmp_path) -> None:
    store = JsonStore(tmp_path)
    await WikimediaImages(store, FakeWikimedia()).artist_images([artist("Q1")])
    (tmp_path / WIKIMEDIA_FILES.filename).write_text("{")
    lookups = FakeWikimedia()
    images = await WikimediaImages(store, lookups).artist_images([artist("Q1")])
    assert images == {"wikidata:Q1": IMAGE}
    assert lookups.asked == [[FILE]]
    assert len(list(tmp_path.glob("wikimedia/files.json.*.damaged"))) == 1


async def test_a_saved_file_without_its_addresses_is_no_photo_until_asked_again(
    tmp_path, caplog: pytest.LogCaptureFixture
) -> None:
    store = JsonStore(tmp_path)
    portraits: dict[str, str | None] = {"Q1": FILE}
    store.write(WIKIDATA_PORTRAITS, portraits)
    addressless: dict[str, Record | None] = {FILE: {"title": f"File:{FILE}", "imageinfo": [{}]}}
    store.write(WIKIMEDIA_FILES, addressless)
    assert await WikimediaImages(store, None).artist_images([artist("Q1")]) == {}
    assert [r.message for r in caplog.records] == ["wikimedia_file_unreadable"]
    lookups = FakeWikimedia()
    images = await WikimediaImages(store, lookups).artist_images([artist("Q1")])
    assert images == {"wikidata:Q1": IMAGE}
    assert lookups.asked == [[FILE]]
    assert await WikimediaImages(store, None).artist_images([artist("Q1")]) == images
