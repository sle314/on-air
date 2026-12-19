import socket
from datetime import UTC, datetime, tzinfo
from pathlib import Path

import pytest
from pydantic import JsonValue
from yt_dlp.utils import DownloadError

from on_air.audio import download as download_module
from on_air.domain.models import Episode, ReferenceTrack
from on_air.services.first_seen import FirstSeenDates
from on_air.sources.base import ReferenceUnavailableError
from on_air.sources.ytdlp import mapping
from on_air.sources.ytdlp import source as source_module
from on_air.sources.ytdlp.mapping import Info, to_episode, to_reference_tracks
from on_air.sources.ytdlp.source import (
    MAX_DEPTH,
    YtDlpSource,
    extract_info,
    extract_options,
)
from on_air.storage import EPISODES, JsonStore
from tests.fakes import UNTHROTTLED, FakeClock

VIDEO = "https://www.youtube.com/watch?v=set1"
CHANNEL = "https://www.youtube.com/@club"


def video(video_id: str, **extra: JsonValue) -> dict[str, JsonValue]:
    return {
        "id": video_id,
        "extractor_key": "Youtube",
        "webpage_url": f"https://www.youtube.com/watch?v={video_id}",
        "title": f"Set {video_id}",
        "duration": 3600.4,
        **extra,
    }


SITE: dict[str, Info] = {
    VIDEO: video(
        "set1",
        timestamp=1765000000,
        chapters=[
            {"title": "Intro", "start_time": 0},
            {"title": "01. Mamas Gun – This Is the Day", "start_time": 95.4},  # noqa: RUF001
            {"title": "Ezra Collective - What Am I to Do?", "start_time": 400.0},
        ],
    ),
    CHANNEL: {"entries": [
        video("a", upload_date="20261204"),
        {"_type": "url", "id": "b", "url": "https://www.youtube.com/watch?v=b"},
        {"_type": "playlist", "url": "https://www.youtube.com/@club/streams"},
        {"_type": "url", "id": "private", "url": "https://www.youtube.com/watch?v=private"},
        {"_type": "url", "id": "undated", "url": "https://www.youtube.com/watch?v=undated"},
        {"_type": "url", "id": "broken", "url": "https://www.youtube.com/watch?v=broken"},
        None,
    ]},
    "https://www.youtube.com/watch?v=b": video("b", upload_date="20261127"),
    "https://www.youtube.com/@club/streams": {"entries": [video("c", upload_date="20261120")]},
    "https://www.youtube.com/watch?v=undated": video("undated"),
    "https://www.youtube.com/watch?v=broken": {"title": "no id"},
}  # fmt: skip


async def from_site(url: str, *, flat: bool) -> Info:  # noqa: ARG001
    if url not in SITE:
        raise DownloadError(url)
    return SITE[url]


SOURCE = YtDlpSource(from_site, UNTHROTTLED)


def test_handles_sites_yt_dlp_knows() -> None:
    assert SOURCE.handles(VIDEO)
    assert SOURCE.handles("https://soundcloud.com/artist/a-mix")
    assert not SOURCE.handles("https://example.com/set.mp3")
    assert not SOURCE.handles("/Users/me/set.mp3")


@pytest.mark.parametrize("info", [{"title": "no id"}, video("far", timestamp=10**20)])
def test_an_episode_without_an_id_or_with_an_impossible_date_is_malformed(info: Info) -> None:
    with pytest.raises(mapping.MalformedInfoError):
        to_episode(info)


async def test_episode_names_the_site_it_came_from() -> None:
    found = await SOURCE.episode(VIDEO)
    assert (found.source, found.external_id, found.title) == ("youtube", "set1", "Set set1")
    assert (found.duration_s, found.url) == (3600, VIDEO)
    assert found.published_at == datetime(2025, 12, 6, 5, 46, 40, tzinfo=UTC)


async def test_chapters_named_artist_and_title_are_the_tracklist() -> None:
    tracks = await SOURCE.reference_tracklist(await SOURCE.episode(VIDEO))
    assert tracks == [
        ReferenceTrack(artist="Mamas Gun", title="This Is the Day", start_s=95),
        ReferenceTrack(artist="Ezra Collective", title="What Am I to Do?", start_s=400.0),
    ]


async def test_missing_tracklist_is_reported_unavailable() -> None:
    gone = (await SOURCE.episode(VIDEO)).model_copy(
        update={"url": "https://www.youtube.com/watch?v=gone"}
    )
    with pytest.raises(ReferenceUnavailableError):
        await SOURCE.reference_tracklist(gone)


async def test_a_channel_lists_videos_of_every_tab() -> None:
    found = [episode async for episode in SOURCE.account_episodes(CHANNEL)]
    assert [episode.external_id for episode in found] == ["a", "b", "c", "undated"]
    assert [episode.published_at for episode in found[:3]] == [
        datetime(2026, 12, 4, tzinfo=UTC),
        datetime(2026, 11, 27, tzinfo=UTC),
        datetime(2026, 11, 20, tzinfo=UTC),
    ]


async def test_an_entry_not_naming_its_extractor_gets_the_source_of_its_address() -> None:
    entry: dict[str, JsonValue] = {
        "id": "x",
        "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        "upload_date": "20261204",
    }

    async def extract(url: str, *, flat: bool) -> Info:  # noqa: ARG001
        return {"entries": [entry]}

    listed = [e async for e in YtDlpSource(extract, UNTHROTTLED).account_episodes(CHANNEL)]
    looked_up = await YtDlpSource(from_site, UNTHROTTLED).episode(VIDEO)
    assert [episode.source for episode in listed] == [looked_up.source] == ["youtube"]


async def test_a_playlist_listing_itself_is_followed_only_so_deep() -> None:
    loop = "https://www.youtube.com/playlist?list=loop"
    asked: list[str] = []

    async def extract(url: str, *, flat: bool) -> Info:  # noqa: ARG001
        asked.append(url)
        return {"entries": [video("a", upload_date="20261204"), {"_type": "playlist", "url": loop}]}

    found = [
        episode.external_id
        async for episode in YtDlpSource(extract, UNTHROTTLED).account_episodes(loop)
    ]
    assert found == ["a"] * (MAX_DEPTH + 1)
    assert asked == [loop] * (MAX_DEPTH + 1)


class FrozenDatetime(datetime):
    @classmethod
    def now(cls, tz: tzinfo | None = None) -> FrozenDatetime:
        return cls(2026, 12, 17, 9, 30, tzinfo=tz)


def test_media_without_an_upload_date_uses_its_release_or_now(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(mapping, "datetime", FrozenDatetime)
    released = to_episode(video("r", release_timestamp=1765000000, upload_date="20200101"))
    assert released.published_at == datetime(2025, 12, 6, 5, 46, 40, tzinfo=UTC)
    released_on = to_episode(video("d", release_date="20261130"))
    assert released_on.published_at == datetime(2026, 11, 30, tzinfo=UTC)
    undated = to_episode(video("u"))
    assert undated.published_at == datetime(2026, 12, 17, 9, 30, tzinfo=UTC)


def test_one_episode_is_never_read_as_the_playlist_it_is_in(tmp_path: Path) -> None:
    assert extract_options(flat=False)["noplaylist"] is True
    assert extract_options(flat=True)["noplaylist"] is False
    assert download_module.download_options(tmp_path)["noplaylist"] is True


@pytest.fixture
def offline(monkeypatch: pytest.MonkeyPatch) -> None:
    def refuse(*_args: object, **_kwargs: object) -> None:
        message = "no network in tests"
        raise OSError(message)

    monkeypatch.setattr(socket.socket, "connect", refuse)


@pytest.mark.usefixtures("offline")
async def test_a_page_only_the_generic_extractor_reads_is_never_fetched() -> None:
    with pytest.raises(DownloadError, match="No suitable extractor"):
        await extract_info("https://example.com/set.mp3", flat=True)


class Counted:
    def __init__(self, site: dict[str, Info]) -> None:
        self.site = site
        self.asked: list[str] = []

    async def __call__(self, url: str, *, flat: bool) -> Info:  # noqa: ARG002
        self.asked.append(url)
        if url not in self.site:
            raise DownloadError(url)
        return self.site[url]


async def test_audio_is_downloaded_with_the_episode_read_from_its_site_once(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    given: list[Info | None] = []

    async def download(url: str, target: Path, info: Info | None = None) -> Path:
        given.append(info)
        return target / url.rsplit("=", 1)[-1]

    monkeypatch.setattr(source_module, "download_audio", download)
    extract = Counted(SITE)
    source = YtDlpSource(extract, UNTHROTTLED)
    found = await source.episode(VIDEO)
    assert await source.audio(found, tmp_path) == tmp_path / "set1"
    await source.reference_tracklist(found)
    assert extract.asked == [VIDEO]
    assert given == [SITE[VIDEO]]


async def test_a_live_stream_is_neither_listed_nor_analysed() -> None:
    live = "https://www.youtube.com/watch?v=live"
    site: dict[str, Info] = {
        CHANNEL: {
            "entries": [
                video("a", upload_date="20261204"),
                video("now", upload_date="20261217", live_status="is_live"),
                {"_type": "url", "id": "live", "url": live},
            ]
        },
        live: video("live", is_live=True),
    }
    source = YtDlpSource(Counted(site), UNTHROTTLED)
    assert [e.external_id async for e in source.account_episodes(CHANNEL)] == ["a"]
    with pytest.raises(DownloadError, match="live"):
        await source.episode(live)


async def test_a_channel_walk_is_paced() -> None:
    clock = FakeClock()
    source = YtDlpSource(Counted(SITE), clock.throttle(1.0))
    assert len([e async for e in source.account_episodes(CHANNEL)]) == 4
    assert clock.slept == [1.0] * 5


@pytest.mark.usefixtures("offline")
def test_a_live_stream_is_never_downloaded(tmp_path: Path) -> None:
    live = {
        "id": "live",
        "title": "Live",
        "is_live": True,
        "extractor": "youtube",
        "extractor_key": "Youtube",
        "webpage_url": "https://www.youtube.com/watch?v=live",
        "url": "https://example.com/live.m3u8",
        "ext": "mp4",
    }
    with pytest.raises(DownloadError, match="live"):
        download_module._download(live["webpage_url"], tmp_path, live)  # noqa: SLF001


def test_fields_of_the_wrong_type_are_read_as_missing() -> None:
    found = to_episode(
        video(
            "w",
            timestamp="soon",
            upload_date="20261130",
            duration="long",
            tags=["house", 3],
            live_status={"is": "live"},
        )
    )
    assert found.published_at == datetime(2026, 11, 30, tzinfo=UTC)
    assert (found.duration_s, found.tags) == (0, ("house",))
    chapters: list[JsonValue] = [{"title": 5}, None, {"title": "A - B", "start_time": "x"}]
    assert to_reference_tracks(video("w", chapters=chapters)) == [
        ReferenceTrack(artist="A", title="B", start_s=None)
    ]


FIRST_SEEN = datetime(2026, 10, 1, tzinfo=UTC)


async def test_an_undated_episode_keeps_the_date_it_was_first_seen() -> None:
    asked: list[str] = []

    def first_seen(episode: Episode) -> datetime:
        asked.append(episode.external_id)
        return FIRST_SEEN

    source = YtDlpSource(from_site, UNTHROTTLED, first_seen)
    found = {e.external_id: e.published_at async for e in source.account_episodes(CHANNEL)}
    assert found["undated"] == FIRST_SEEN
    assert found["a"] == datetime(2026, 12, 4, tzinfo=UTC)
    assert asked == ["undated"]


async def test_a_saved_listing_dates_an_undated_episode(tmp_path: Path) -> None:
    source = YtDlpSource(from_site, UNTHROTTLED)
    listed = [e async for e in source.account_episodes(CHANNEL)]
    undated = next(e for e in listed if e.external_id == "undated")
    saved = undated.model_copy(update={"published_at": FIRST_SEEN})
    JsonStore(tmp_path / "shows" / "club").write(EPISODES, [saved])

    dates = FirstSeenDates(tmp_path / "runs", tmp_path / "shows")
    again = YtDlpSource(from_site, UNTHROTTLED, dates)
    assert (await again.episode("https://www.youtube.com/watch?v=undated")).published_at == (
        FIRST_SEEN
    )
