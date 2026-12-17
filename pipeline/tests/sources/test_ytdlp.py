from datetime import UTC, datetime, tzinfo
from pathlib import Path

import pytest
from yt_dlp.utils import DownloadError

from audio_scraper.domain.models import ReferenceTrack
from audio_scraper.sources.base import ReferenceUnavailableError
from audio_scraper.sources.ytdlp import mapping
from audio_scraper.sources.ytdlp import source as source_module
from audio_scraper.sources.ytdlp.mapping import Info, to_episode
from audio_scraper.sources.ytdlp.source import MAX_DEPTH, YtDlpSource

VIDEO = "https://www.youtube.com/watch?v=set1"
CHANNEL = "https://www.youtube.com/@club"


def video(video_id: str, **extra: object) -> dict[str, object]:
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


SOURCE = YtDlpSource(from_site)


def test_handles_sites_yt_dlp_knows() -> None:
    assert SOURCE.handles(VIDEO)
    assert SOURCE.handles("https://soundcloud.com/artist/a-mix")
    assert not SOURCE.handles("https://example.com/set.mp3")
    assert not SOURCE.handles("/Users/me/set.mp3")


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


async def test_a_playlist_listing_itself_is_followed_only_so_deep() -> None:
    loop = "https://www.youtube.com/playlist?list=loop"
    asked: list[str] = []

    async def extract(url: str, *, flat: bool) -> Info:  # noqa: ARG001
        asked.append(url)
        return {"entries": [video("a", upload_date="20261204"), {"_type": "playlist", "url": loop}]}

    found = [episode.external_id async for episode in YtDlpSource(extract).account_episodes(loop)]
    assert found == ["a"] * (MAX_DEPTH + 1)
    assert asked == [loop] * (MAX_DEPTH + 1)


async def test_audio_is_downloaded(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    async def download(url: str, target: Path) -> Path:
        return target / url.rsplit("=", 1)[-1]

    monkeypatch.setattr(source_module, "download_audio", download)
    assert await SOURCE.audio(await SOURCE.episode(VIDEO), tmp_path) == tmp_path / "set1"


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
