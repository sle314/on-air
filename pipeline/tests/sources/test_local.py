import shutil
import subprocess
from pathlib import Path

import pytest

from audio_scraper.config import Settings
from audio_scraper.domain.models import Episode
from audio_scraper.params import AnalysisParams
from audio_scraper.services.analyze import analyze
from audio_scraper.services.backfill import BackfillOptions, backfill
from audio_scraper.sources.local import LocalSource, content_id
from tests.conftest import TONE_SECONDS, make_context
from tests.fakes import FakeRecognizer, no_progress

SOURCE = LocalSource()


@pytest.fixture
def folder(tmp_path: Path, audio_file: Path) -> Path:
    shows = tmp_path / "recordings"
    shows.mkdir()
    shutil.copy(audio_file, shows / "first set.ogg")
    subprocess.run(  # noqa: S603
        ["ffmpeg", "-v", "error", "-i", str(audio_file), "-metadata", "TITLE=Live at the Pier",  # noqa: S607
         "-c", "copy", str(shows / "second.ogg")],
        check=True,
    )  # fmt: skip
    (shows / "notes.txt").write_text("not audio")
    return shows


def test_handles_paths_and_file_links_only(folder: Path) -> None:
    path = folder / "first set.ogg"
    assert SOURCE.handles(str(path))
    assert SOURCE.handles(path.as_uri())
    assert not SOURCE.handles(str(folder / "missing.ogg"))
    assert not SOURCE.handles("https://example.com/set.ogg")


async def test_episode_comes_from_the_file(folder: Path) -> None:
    found = await SOURCE.episode(str(folder / "second.ogg"))
    assert (found.source, found.title, found.duration_s) == (
        "local",
        "Live at the Pier",
        TONE_SECONDS,
    )
    untitled = await SOURCE.episode((folder / "first set.ogg").as_uri())
    assert untitled.title == "first set"
    assert await SOURCE.audio(untitled, folder) == folder / "first set.ogg"
    assert await SOURCE.reference_tracklist(untitled) == []


async def test_a_moved_or_renamed_file_keeps_its_id(folder: Path, tmp_path: Path) -> None:
    before = await SOURCE.episode(str(folder / "second.ogg"))
    moved = tmp_path / "renamed.ogg"
    (folder / "second.ogg").rename(moved)
    assert (await SOURCE.episode(str(moved))).external_id == before.external_id


async def test_a_folder_lists_its_audio_files(folder: Path) -> None:
    titles = [found.title async for found in SOURCE.account_episodes(str(folder))]
    assert titles == ["first set", "Live at the Pier"]


async def test_analyses_a_file_and_never_deletes_it(settings: Settings, folder: Path) -> None:
    context = make_context(settings, SOURCE, FakeRecognizer(["a", "a", None, "b", "b"]))
    params = AnalysisParams(step_s=20, clip_s=12, stride=1)
    result = await analyze(context, str(folder / "first set.ogg"), params, no_progress)
    assert [play.track.key for play in result.plays] == ["a", "b"]
    found = [episode async for episode in SOURCE.account_episodes(str(folder))][:1]
    context = make_context(settings, SOURCE, FakeRecognizer([]))
    await backfill(context, found, BackfillOptions(params=params), _Quiet())
    assert (folder / "first set.ogg").exists()


class _Quiet:
    def episode(self, episode: Episode, index: int, total: int) -> None:
        pass

    def clips(self, done: int, total: int) -> None:
        pass


def test_files_that_differ_only_in_the_middle_get_different_ids(tmp_path: Path) -> None:
    silence = bytes(3 << 20)
    first, second = tmp_path / "a.wav", tmp_path / "b.wav"
    first.write_bytes(silence)
    second.write_bytes(silence[: 3 << 19] + b"\x01" + silence[(3 << 19) + 1 :])
    assert content_id(first) != content_id(second)


async def test_an_unreadable_file_is_left_out_of_the_listing(folder: Path) -> None:
    (folder / "broken.mp3").write_bytes(b"not really audio")
    titles = [found.title async for found in SOURCE.account_episodes(str(folder))]
    assert titles == ["first set", "Live at the Pier"]
