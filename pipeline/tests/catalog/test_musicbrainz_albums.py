from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
import respx
from pydantic import JsonValue

from on_air.answers import Record
from on_air.catalog.musicbrainz_api import API, MusicBrainz
from on_air.domain.albums import Album, BandAlbums, albums_file, read_band_albums
from on_air.domain.bands import Band
from on_air.services.albums import fetch_band_albums, refresh_albums
from on_air.storage import JsonStore
from on_air.throttle import Throttle

BAND = Band(slug="the-band", mbid="band-mbid")


def group(gid: str, title: str, released: str, *secondary: str) -> Record:
    return {
        "id": gid,
        "title": title,
        "primary-type": "Album",
        "secondary-types": list(secondary),
        "first-release-date": released,
    }


def release(rid: str, date: str, *songs: str, film: bool = False) -> Record:
    media: list[JsonValue] = [{"format": "CD", "tracks": [{"title": s} for s in songs]}]
    if film:
        media.append({"format": "DVD-Video", "tracks": [{"title": "Making Of"}]})
    return {"id": rid, "date": date, "media": media}


@respx.mock
async def test_takes_each_studio_album_oldest_first_with_its_songs_as_first_released() -> None:
    groups = respx.get(f"{API}/release-group").mock(
        side_effect=[
            httpx.Response(
                200,
                json={
                    "release-groups": [group("g2", "Second", "2020-05-01")],
                    "release-group-count": 4,
                },
            ),
            httpx.Response(
                200,
                json={
                    "release-groups": [
                        group("live", "Alive", "2021", "Live"),
                        group("best", "Best Of", "2022", "Compilation"),
                        group("g1", "First", "2017-08-25"),
                    ],
                    "release-group-count": 4,
                },
            ),
        ]
    )

    def releases(request: httpx.Request) -> httpx.Response:
        by_group = {
            # A deluxe edition years later adds a song, which the album as released lacks.
            "g1": [
                release("deluxe", "2019", "One", "Two", "Bonus"),
                release("cd", "2017-08-25", "One", "Two"),
            ],
            "g2": [release("cd2", "2020-05-01", "Three", film=True)],
        }
        found = by_group[request.url.params["release-group"]]
        return httpx.Response(200, json={"releases": found, "release-count": len(found)})

    respx.get(f"{API}/release").mock(side_effect=releases)
    async with httpx.AsyncClient() as http:
        found = await fetch_band_albums(MusicBrainz(http, Throttle(0)), BAND)

    assert found.mbid == "band-mbid"
    assert found.albums == (
        Album(id="g1", title="First", released="2017-08-25", songs=("One", "Two")),
        Album(id="g2", title="Second", released="2020-05-01", songs=("Three",)),
    )
    # The second page starts after the first, until the count is reached.
    assert [call.request.url.params["offset"] for call in groups.calls] == ["0", "1"]
    assert groups.calls.last.request.url.params["artist"] == "band-mbid"


class FakeLookups:
    def __init__(self, *, failing: frozenset[str] = frozenset()) -> None:
        self.asked: list[str] = []
        self._failing = failing

    async def album_groups(self, mbid: str) -> list[Record]:
        self.asked.append(mbid)
        if mbid in self._failing:
            message = "down"
            raise httpx.ConnectError(message)
        return [group(f"{mbid}-album", "Only", "2020")]

    async def releases(self, group_id: str) -> list[Record]:
        return [release(f"{group_id}-release", "2020", "Song")]


async def test_a_load_fetches_only_albums_missing_stale_or_of_another_id(tmp_path: Path) -> None:
    store = JsonStore(tmp_path)
    now = datetime(2026, 12, 26, tzinfo=UTC)
    fresh = BandAlbums(mbid="fresh", synced_at=now - timedelta(days=29))
    store.write(albums_file("fresh"), fresh)
    store.write(albums_file("stale"), BandAlbums(mbid="stale", synced_at=now - timedelta(days=31)))
    store.write(albums_file("moved"), BandAlbums(mbid="old-id", synced_at=now))
    kept = BandAlbums(mbid="down", synced_at=now - timedelta(days=90))
    store.write(albums_file("down"), kept)
    bands = [Band(slug=slug, mbid=slug) for slug in ("fresh", "stale", "moved", "new", "down")]
    lookups = FakeLookups(failing=frozenset(["down"]))

    failed = await refresh_albums(lookups, store, bands, now=now)

    assert lookups.asked == ["stale", "moved", "new", "down"]
    assert failed == ["down"]
    assert read_band_albums(store, "fresh") == fresh
    assert read_band_albums(store, "down") == kept
    new = read_band_albums(store, "new")
    assert new is not None
    assert [album.title for album in new.albums] == ["Only"]
