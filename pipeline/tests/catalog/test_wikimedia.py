from collections.abc import Sequence

import httpx
import respx

from audio_scraper.catalog.facts import ArtistFacts, ArtistImage
from audio_scraper.catalog.wikimedia import (
    COMMONS_API,
    WIKIDATA_SPARQL,
    Record,
    Wikimedia,
    WikimediaImages,
)
from audio_scraper.storage import JsonStore
from audio_scraper.throttle import Throttle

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


IMAGE = ArtistImage(
    url="https://upload.wikimedia.org/400px.jpg",
    page_url="https://commons.wikimedia.org/wiki/File:Balasevic_2009.jpg",
    source="wikimedia",
    author="Ana & Bo",
    licence="CC BY-SA 3.0",
    licence_url="https://creativecommons.org/licenses/by-sa/3.0",
)


class FakeWikimedia:
    def __init__(self) -> None:
        self.asked: list[list[str]] = []

    async def portraits(self, items: Sequence[str]) -> dict[str, str | None]:
        self.asked.append(list(items))
        return {item: FILE if item == "Q1" else None for item in items}

    async def files(self, names: Sequence[str]) -> dict[str, Record | None]:
        self.asked.append(list(names))
        return {name: file_page(name) for name in names}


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
                    {"item": {"value": f"{entity}Q1"}, "image": {"value": f"{path}Zz.jpg"}},
                    {
                        "item": {"value": f"{entity}Q1"},
                        "image": {"value": f"{path}Balasevic%202009.jpg"},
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
    assert commons.calls.last.request.headers["User-Agent"].startswith("audio-scraper/")


async def test_a_refused_batch_keeps_what_came_before_and_is_asked_again(tmp_path) -> None:
    class Refusing(FakeWikimedia):
        async def files(self, names: Sequence[str]) -> dict[str, Record | None]:
            raise httpx.ConnectError(", ".join(names))

    store = JsonStore(tmp_path)
    assert await WikimediaImages(store, Refusing()).artist_images([artist("Q1")]) == {}
    lookups = FakeWikimedia()
    images = await WikimediaImages(store, lookups).artist_images([artist("Q1")])
    assert (images, lookups.asked) == ({"wikidata:Q1": IMAGE}, [[FILE]])


@respx.mock
async def test_a_refusal_in_a_normal_reply_is_not_saved_as_no_photo(tmp_path) -> None:
    entity = "http://www.wikidata.org/entity/"
    path = "http://commons.wikimedia.org/wiki/Special:FilePath/"
    respx.get(WIKIDATA_SPARQL).respond(
        json={
            "results": {
                "bindings": [
                    {"item": {"value": f"{entity}Q1"}, "image": {"value": f"{path}{FILE}"}}
                ]
            }
        }
    )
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
