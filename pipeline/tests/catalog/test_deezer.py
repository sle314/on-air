from collections.abc import Sequence

import httpx
import pytest
import respx

from on_air.catalog.deezer import API, Deezer, DeezerImages, DeezerRefusedError
from on_air.catalog.facts import ArtistFacts, ArtistImage
from on_air.catalog.pictures import ArtistPictures
from on_air.catalog.wikimedia import Record
from on_air.storage import DEEZER_ARTISTS, JsonStore
from on_air.throttle import Throttle
from tests.factories import IMAGE

PHOTO = "https://cdn-images.dzcdn.net/images/artist/abc/1000x1000-000000-80-0-0.jpg"
PLACEHOLDER = "https://cdn-images.dzcdn.net/images/artist//1000x1000-000000-80-0-0.jpg"


def deezer_artist(picture: str = PHOTO) -> Record:
    return {"id": 7, "link": "https://www.deezer.com/artist/7", "picture_xl": picture}


class FakeItems:
    def __init__(self) -> None:
        self.asked: list[list[str]] = []

    async def deezer_ids(self, items: Sequence[str]) -> dict[str, str | None]:
        self.asked.append(list(items))
        return {item: {"Q1": "7", "Q2": "8"}.get(item) for item in items}


class FakeDeezer:
    def __init__(self, artists: dict[str, Record | None]) -> None:
        self.artists = artists
        self.asked: list[str] = []

    async def artist(self, deezer_id: str) -> Record | None:
        self.asked.append(deezer_id)
        return self.artists.get(deezer_id)


def artist(item: str) -> ArtistFacts:
    return ArtistFacts(name="Someone", ids={"wikidata": item})


async def test_finds_each_press_photo_once_by_the_id_wikidata_gives(tmp_path) -> None:
    store = JsonStore(tmp_path)
    deezer = FakeDeezer({"7": deezer_artist(), "8": deezer_artist(PLACEHOLDER)})
    images = await DeezerImages(store, FakeItems(), deezer).artist_images(
        [artist("Q1"), artist("Q2"), artist("Q3")]
    )
    assert images == {
        "wikidata:Q1": ArtistImage(
            url=PHOTO, page_url="https://www.deezer.com/artist/7", source="deezer"
        )
    }
    assert deezer.asked == ["7", "8"]
    again = FakeDeezer({})
    offline = await DeezerImages(store, None, None).artist_images([artist("Q1")])
    assert offline == images
    assert await DeezerImages(store, FakeItems(), again).artist_images([artist("Q1")]) == images
    assert again.asked == []


async def test_a_failed_lookup_is_not_saved_and_is_asked_again(tmp_path) -> None:
    class Refusing(FakeDeezer):
        async def artist(self, deezer_id: str) -> Record | None:
            raise DeezerRefusedError(deezer_id)

    store = JsonStore(tmp_path)
    refused = DeezerImages(store, FakeItems(), Refusing({}))
    assert await refused.artist_images([artist("Q1")]) == {}
    assert not refused.complete
    assert "7" not in (store.read(DEEZER_ARTISTS) or {})
    images = await DeezerImages(
        store, FakeItems(), FakeDeezer({"7": deezer_artist()})
    ).artist_images([artist("Q1")])
    assert list(images) == ["wikidata:Q1"]


@respx.mock
async def test_an_unknown_artist_is_none_and_a_refusal_slows_the_pace() -> None:
    respx.get(f"{API}/artist/1").respond(json={"error": {"code": 800, "message": "no data"}})
    respx.get(f"{API}/artist/2").respond(json={"error": {"code": 4, "message": "Quota limit"}})
    throttle = Throttle(0)
    async with httpx.AsyncClient() as http:
        deezer = Deezer(http, throttle)
        assert await deezer.artist("1") is None
        assert await deezer.artist("1 OR 2") is None
        with pytest.raises(DeezerRefusedError):
            await deezer.artist("2")
    assert throttle.interval_s > 0


class Fixed:
    complete = True

    def __init__(self, images: dict[str, ArtistImage]) -> None:
        self.images = images

    async def artist_images(self, artists: object) -> dict[str, ArtistImage]:  # noqa: ARG002
        return self.images


async def test_a_logo_comes_first_then_a_press_photo_then_any_photo() -> None:
    logo = IMAGE.model_copy(update={"kind": "logo"})
    press = ArtistImage(url=PHOTO, page_url="https://www.deezer.com/artist/7", source="deezer")
    free = Fixed({"wikidata:Q1": logo, "wikidata:Q2": IMAGE, "wikidata:Q3": IMAGE})
    found = Fixed({"wikidata:Q1": press, "wikidata:Q2": press})
    images = await ArtistPictures(free, found).artist_images([])
    assert images == {"wikidata:Q1": logo, "wikidata:Q2": press, "wikidata:Q3": IMAGE}
