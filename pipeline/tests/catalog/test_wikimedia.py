import httpx
import respx

from audio_scraper.catalog.facts import ArtistFacts, ArtistImage
from audio_scraper.catalog.wikimedia import (
    COMMONS_API,
    WIKIDATA_API,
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
        self.asked: list[str] = []

    async def portrait(self, item: str) -> str | None:
        self.asked.append(item)
        return FILE if item == "Q1" else None

    async def file(self, name: str) -> Record | None:
        self.asked.append(name)
        return file_page(name)


def artist(*items: str) -> ArtistFacts:
    ids = {"musicbrainz": f"mb-{'-'.join(items)}"} | ({"wikidata": items[0]} if items else {})
    return ArtistFacts(name="Someone", ids=ids)


async def test_finds_each_photo_once_with_its_credit(tmp_path) -> None:
    store = JsonStore(tmp_path)
    lookups = FakeWikimedia()
    artists = [artist("Q1"), artist("Q2"), artist()]
    images = await WikimediaImages(store, lookups).artist_images(artists)
    assert images == {"wikidata:Q1": IMAGE}
    assert lookups.asked == ["Q1", FILE, "Q2"]
    again = FakeWikimedia()
    assert await WikimediaImages(store, again).artist_images(artists) == images
    assert again.asked == []
    assert await WikimediaImages(store, None).artist_images(artists) == images


@respx.mock
async def test_asks_wikidata_for_the_preferred_photo_then_commons_for_it() -> None:
    claims = respx.get(WIKIDATA_API).respond(
        json={
            "claims": {
                "P18": [
                    {"rank": "deprecated", "mainsnak": {"datavalue": {"value": "old.jpg"}}},
                    {"rank": "normal", "mainsnak": {"datavalue": {"value": "other.jpg"}}},
                    {"rank": "preferred", "mainsnak": {"datavalue": {"value": FILE}}},
                ]
            }
        }
    )
    commons = respx.get(COMMONS_API).respond(json={"query": {"pages": [file_page()]}})
    async with httpx.AsyncClient() as http:
        wikimedia = Wikimedia(http, Throttle(0))
        assert await wikimedia.portrait("Q1") == FILE
        assert await wikimedia.file(FILE) == file_page()
    assert claims.calls.last.request.url.params["entity"] == "Q1"
    assert commons.calls.last.request.url.params["titles"] == f"File:{FILE}"
    assert commons.calls.last.request.headers["User-Agent"].startswith("audio-scraper/")


@respx.mock
async def test_an_item_without_a_photo_or_a_missing_file_is_none() -> None:
    respx.get(WIKIDATA_API).respond(json={"claims": {}})
    respx.get(COMMONS_API).respond(
        json={"query": {"pages": [{"title": "File:x", "missing": True}]}}
    )
    async with httpx.AsyncClient() as http:
        wikimedia = Wikimedia(http, Throttle(0))
        assert await wikimedia.portrait("Q9") is None
        assert await wikimedia.file("x") is None
