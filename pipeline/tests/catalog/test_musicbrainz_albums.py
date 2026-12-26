import httpx
import respx

from on_air.catalog.musicbrainz_api import API, MusicBrainz
from on_air.domain.albums import Album
from on_air.domain.bands import Band
from on_air.services.albums import fetch_band_albums
from on_air.throttle import Throttle

BAND = Band(slug="the-band", mbid="band-mbid")


def group(gid: str, title: str, released: str, *secondary: str) -> dict[str, object]:
    return {
        "id": gid,
        "title": title,
        "primary-type": "Album",
        "secondary-types": list(secondary),
        "first-release-date": released,
    }


def release(rid: str, date: str, *songs: str, film: bool = False) -> dict[str, object]:
    media: list[dict[str, object]] = [{"format": "CD", "tracks": [{"title": s} for s in songs]}]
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
