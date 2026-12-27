import httpx
import pytest
import respx

from on_air.answers import Record
from on_air.catalog.cover_art import API, CoverArtArchive, ReleaseCovers, release_groups
from on_air.catalog.facts import SongCover, SongFacts
from on_air.storage import CAA_RELEASE_GROUPS, JsonStore
from on_air.throttle import Throttle


def release(group_id: str, kind: str, when: str | None = None, *more: str) -> Record:
    group: Record = {"id": group_id, "primary-type": kind, "secondary-types": list(more)}
    return {"date": when, "release-group": group, "title": "kept out of the saved answer"}


def images(group_id: str, *, front: bool = True) -> Record:
    image = f"http://coverartarchive.org/release/{group_id}/1.jpg"
    thumbnails = {"500": f"http://coverartarchive.org/release/{group_id}/1-500.jpg"}
    return {"images": [{"front": front, "image": image, "thumbnails": thumbnails}]}


def cover(group_id: str) -> SongCover:
    return SongCover(
        url=f"https://coverartarchive.org/release/{group_id}/1-500.jpg",
        page_url=f"https://musicbrainz.org/release-group/{group_id}",
        source="coverartarchive",
    )


def song(mbid: str) -> SongFacts:
    return SongFacts(ids={"musicbrainz": mbid})


class FakeReleases:
    def __init__(self, releases: dict[str, list[Record]]) -> None:
        self.releases = releases
        self.asked: list[str] = []

    async def recording_releases(self, mbid: str) -> list[Record]:
        self.asked.append(mbid)
        return self.releases.get(mbid, [])


class FakeArchive:
    def __init__(self, groups: dict[str, Record]) -> None:
        self.groups = groups
        self.asked: list[str] = []

    async def release_group(self, group_id: str) -> Record | None:
        self.asked.append(group_id)
        return self.groups.get(group_id)


def test_a_single_comes_first_then_the_first_album_then_an_ep() -> None:
    found = release_groups(
        [
            release("ep", "EP", "1980"),
            release("later-album", "Album", "1985"),
            release("album", "Album", "1984-02"),
            release("album", "Album", "1990"),
            release("undated-single", "Single"),
            release("single", "Single", "1984-05"),
            release("best-of", "Album", "1983", "Compilation"),
            release("live", "Album", "1983", "Live"),
            release("other", "Broadcast", "1983"),
        ]
    )
    assert found == ["single", "undated-single", "album", "later-album", "ep"]


async def test_takes_the_first_release_with_a_front_cover_and_asks_each_once(tmp_path) -> None:
    store = JsonStore(tmp_path)
    releases = FakeReleases(
        {
            "rec-1": [release("single", "Single", "1984"), release("album", "Album", "1984")],
            "rec-2": [release("back-only", "Single", "1990"), release("album2", "Album", "1991")],
        }
    )
    archive = FakeArchive(
        {"album": images("album"), "back-only": images("back-only", front=False)}
        | {"album2": images("album2")}
    )
    covers = ReleaseCovers(store, releases, archive)
    found = await covers.song_covers([song("rec-1"), song("rec-2"), SongFacts()])
    assert found == {"musicbrainz:rec-1": cover("album"), "musicbrainz:rec-2": cover("album2")}
    assert archive.asked == ["single", "album", "back-only", "album2"]
    assert covers.complete

    assert await ReleaseCovers(store, None, None).song_covers([song("rec-1")]) == {
        "musicbrainz:rec-1": cover("album")
    }
    again = ReleaseCovers(store, FakeReleases({}), FakeArchive({}))
    assert await again.song_covers([song("rec-1"), song("rec-2")]) == found


async def test_a_failed_lookup_is_not_saved_and_is_asked_again(tmp_path) -> None:
    class Failing(FakeArchive):
        async def release_group(self, group_id: str) -> Record | None:
            raise httpx.ConnectError(group_id)

    store = JsonStore(tmp_path)
    releases = FakeReleases({"rec-1": [release("single", "Single", "1984")]})
    failed = ReleaseCovers(store, releases, Failing({}))
    assert await failed.song_covers([song("rec-1")]) == {}
    assert not failed.complete
    assert "single" not in (store.read(CAA_RELEASE_GROUPS) or {})

    archive = FakeArchive({"single": images("single")})
    found = await ReleaseCovers(store, releases, archive).song_covers([song("rec-1")])
    assert found == {"musicbrainz:rec-1": cover("single")}
    assert releases.asked == ["rec-1"]


@respx.mock
async def test_a_group_with_no_covers_is_none_and_other_errors_fail() -> None:
    respx.get(f"{API}/release-group/none").respond(404)
    respx.get(f"{API}/release-group/broken").respond(400)
    async with httpx.AsyncClient() as http:
        archive = CoverArtArchive(http, Throttle(0))
        assert await archive.release_group("none") is None
        with pytest.raises(httpx.HTTPStatusError):
            await archive.release_group("broken")
