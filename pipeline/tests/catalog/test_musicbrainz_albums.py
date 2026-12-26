from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
import respx
from pydantic import JsonValue, TypeAdapter

from on_air.answers import Record
from on_air.catalog.musicbrainz_api import API, MusicBrainz
from on_air.domain.albums import PICKED_BY, Album, BandAlbums, albums_file, read_band_albums
from on_air.domain.bands import Band
from on_air.failures import MAX_FAILURES_IN_A_ROW
from on_air.services.albums import fetch_band_albums, refresh_albums
from on_air.storage import JsonStore
from on_air.throttle import Throttle

BAND = Band(slug="the-band", mbid="band-mbid")


def group(gid: str, title: str, released: str, *secondary: str, primary: str = "Album") -> Record:
    return {
        "id": gid,
        "title": title,
        "primary-type": primary,
        "secondary-types": list(secondary),
        "first-release-date": released,
    }


def release(rid: str, date: str, *songs: str, film: bool = False) -> Record:
    """Each song printed as titled; "Printed=Song" prints it apart from the song's own title,
    and a leading "~" marks a recording made live."""
    tracks: list[JsonValue] = [
        {
            "title": printed.lstrip("~"),
            "recording": {
                "id": own or printed,
                "title": own or printed.lstrip("~"),
                "disambiguation": "live, 2000-08-26" if printed.startswith("~") else "",
            },
        }
        for printed, _, own in (song.partition("=") for song in songs)
    ]
    media: list[JsonValue] = [{"format": "CD", "tracks": tracks}]
    if film:
        media.append({"format": "DVD-Video", "tracks": [{"title": "Making Of"}]})
    return {"id": rid, "date": date, "media": media}


@respx.mock
async def test_takes_albums_and_eps_oldest_first_with_every_song_any_release_has() -> None:
    groups = respx.get(f"{API}/release-group").mock(
        side_effect=[
            httpx.Response(
                200,
                json={
                    "release-groups": [group("g2", "Second", "2020-05-01", primary="EP")],
                    "release-group-count": 5,
                },
            ),
            httpx.Response(
                200,
                json={
                    "release-groups": [
                        group("live", "Alive", "2021", "Live"),
                        group("best", "Best Of", "2022", "Compilation"),
                        group("g1", "First", "2017-08-25"),
                        group("g3", "Reissue", "2021", primary="EP"),
                    ],
                    "release-group-count": 5,
                },
            ),
        ]
    )

    def releases(request: httpx.Request) -> httpx.Response:
        by_group = {
            # Most releases have two songs, one printed censored, and one of them has a song
            # of its own in its place. A deluxe edition adds a song of its own, a remix of one
            # of them, a remix of a song on no album, which counts as that song, and a song of
            # another album, and a live take of one by the end of its title, which count there.
            "g1": [
                release(
                    "deluxe",
                    "2017-08-25",
                    "One",
                    "Shit",
                    "Bonus",
                    "Shit (Remix)",
                    "B-Side (Remix)",
                    "Three Times a Coda",
                    "~Coda",
                ),
                release("uk", "2017-08-25", "One", "Swapped In"),
                release("vinyl", "2018", "One", "S***=Shit"),
                release("cd", "2018", "One", "Shit"),
            ],
            "g2": [release("cd2", "2020-05-01", "Three Times a Coda", film=True)],
            # A reissue of the EP before it, adding only a remix, so it isn't kept.
            "g3": [release("ep", "2021", "Three Times a Coda", "Three Times a Coda (Remix)")],
        }
        found = by_group[request.url.params["release-group"]]
        return httpx.Response(200, json={"releases": found, "release-count": len(found)})

    respx.get(f"{API}/release").mock(side_effect=releases)
    async with httpx.AsyncClient() as http:
        found = await fetch_band_albums(MusicBrainz(http, Throttle(0)), BAND)

    assert found.mbid == "band-mbid"
    assert found.albums == (
        Album(
            id="g1",
            title="First",
            released="2017-08-25",
            songs=("One", "Shit", "Bonus", "B-Side", "Swapped In"),
        ),
        Album(
            id="g2", title="Second", kind="ep", released="2020-05-01", songs=("Three Times a Coda",)
        ),
    )
    # The second page starts after the first, until the count is reached.
    assert [call.request.url.params["offset"] for call in groups.calls] == ["0", "1"]
    assert groups.calls.last.request.url.params["artist"] == "band-mbid"


class FakeLookups:
    def __init__(
        self, *, failing: frozenset[str] = frozenset(), unreadable: frozenset[str] = frozenset()
    ) -> None:
        self.asked: list[str] = []
        self._failing = failing
        self._unreadable = unreadable

    async def album_groups(self, mbid: str) -> list[Record]:
        self.asked.append(mbid)
        if mbid in self._unreadable:
            TypeAdapter(int).validate_python("not a number")
        if mbid in self._failing:
            message = "down"
            raise httpx.ConnectError(message)
        return [group(f"{mbid}-album", "Only", "2020")]

    async def releases(self, group_id: str) -> list[Record]:
        return [release(f"{group_id}-release", "2020", "Song")]


async def test_a_load_fetches_only_albums_missing_damaged_stale_or_saved_another_way(
    tmp_path: Path,
) -> None:
    store = JsonStore(tmp_path)
    now = datetime(2026, 12, 26, tzinfo=UTC)

    def saved(mbid: str, days_ago: int, picked_by: int = PICKED_BY) -> BandAlbums:
        return BandAlbums(mbid=mbid, synced_at=now - timedelta(days=days_ago), picked_by=picked_by)

    fresh = saved("fresh", 29)
    store.write(albums_file("fresh"), fresh)
    store.write(albums_file("stale"), saved("stale", 31))
    store.write(albums_file("moved"), saved("old-id", 0))
    store.write(albums_file("old-way"), saved("old-way", 0, picked_by=PICKED_BY - 1))
    kept = saved("down", 90)
    store.write(albums_file("down"), kept)
    (tmp_path / "damaged.json").write_text("{not json")
    slugs = ("fresh", "stale", "moved", "old-way", "damaged", "new", "down")
    bands = [Band(slug=slug, mbid=slug) for slug in slugs]
    lookups = FakeLookups(failing=frozenset(["down"]))

    failed = await refresh_albums(lookups, store, bands, now=now)

    assert lookups.asked == ["stale", "moved", "old-way", "damaged", "new", "down"]
    assert failed == ["down"]
    assert read_band_albums(store, "fresh") == fresh
    assert read_band_albums(store, "down") == kept
    assert read_band_albums(store, "damaged") is not None
    new = read_band_albums(store, "new")
    assert new is not None
    assert [album.title for album in new.albums] == ["Only"]


async def test_an_outage_stops_the_albums_after_failures_in_a_row(tmp_path: Path) -> None:
    slugs = [f"band-{n}" for n in range(MAX_FAILURES_IN_A_ROW + 1)]
    lookups = FakeLookups(failing=frozenset(slugs))
    bands = [Band(slug=slug, mbid=slug) for slug in slugs]
    failed = await refresh_albums(lookups, JsonStore(tmp_path), bands, now=datetime.now(UTC))
    assert lookups.asked == slugs[:MAX_FAILURES_IN_A_ROW]
    assert failed == slugs


async def test_a_band_fetched_between_failures_starts_the_count_again(tmp_path: Path) -> None:
    down = [f"band-{n}" for n in range(2 * (MAX_FAILURES_IN_A_ROW - 1))]
    slugs = [*down[: MAX_FAILURES_IN_A_ROW - 1], "good", *down[MAX_FAILURES_IN_A_ROW - 1 :]]
    lookups = FakeLookups(failing=frozenset(down))
    bands = [Band(slug=slug, mbid=slug) for slug in slugs]
    failed = await refresh_albums(lookups, JsonStore(tmp_path), bands, now=datetime.now(UTC))
    assert lookups.asked == slugs
    assert failed == down


async def test_bands_whose_answer_never_reads_do_not_stop_the_rest(tmp_path: Path) -> None:
    broken = [f"broken-{n}" for n in range(MAX_FAILURES_IN_A_ROW)]
    lookups = FakeLookups(unreadable=frozenset(broken))
    bands = [Band(slug=slug, mbid=slug) for slug in [*broken, "good"]]
    failed = await refresh_albums(lookups, JsonStore(tmp_path), bands, now=datetime.now(UTC))
    assert failed == broken
