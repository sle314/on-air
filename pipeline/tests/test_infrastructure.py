import time
from pathlib import Path

import httpx
import pytest
from shazamio_core import Recognizer

from audio_scraper.audio import ffmpeg
from audio_scraper.audio.ffmpeg import FFmpegError, extract_clip, probe_duration
from audio_scraper.audio.schedule import ClipSchedule
from audio_scraper.config import Settings
from audio_scraper.context import create_shazam_http, open_context
from audio_scraper.http import is_retryable
from audio_scraper.params import AnalysisParams
from audio_scraper.recognition.local import LocalFirst
from audio_scraper.recognition.shazam import ShazamRecognizer
from audio_scraper.sources.registry import SourceRegistry, UnsupportedSourceError
from audio_scraper.storage import CLIPS, JsonStore, episode_dir
from audio_scraper.throttle import Throttle
from tests.conftest import TONE_SECONDS
from tests.factories import clips, episode
from tests.fakes import FakeSource


def test_clip_schedule_covers_audio_without_overrun() -> None:
    assert ClipSchedule.spanning(100, 30, 12).offsets == (0, 30, 60)
    assert ClipSchedule.spanning(5, 30, 12).offsets == (0,)


async def test_ffmpeg_probes_and_cuts_wav_clips(audio_file: Path) -> None:
    assert await probe_duration(audio_file) == pytest.approx(TONE_SECONDS, abs=0.1)
    clip = await extract_clip(audio_file, 10, 12)
    assert clip.startswith(b"fLaC")


async def test_clips_decode_into_shazam_signatures(audio_file: Path) -> None:
    clip = await extract_clip(audio_file, 10, 12)
    signature = await Recognizer().recognize_bytes(clip)
    assert signature.signature.samples > 0


async def test_ffmpeg_errors_are_raised(tmp_path: Path) -> None:
    with pytest.raises(FFmpegError):
        await probe_duration(tmp_path / "missing.mp3")


def test_throttle_backs_off_up_to_a_cap_and_recovers_to_its_base() -> None:
    throttle = Throttle(2, max_interval_s=10)
    for _ in range(5):
        throttle.slow_down()
    assert throttle.interval_s == 10
    for _ in range(50):
        throttle.recover()
    assert throttle.interval_s == 2


async def test_throttle_spaces_out_calls() -> None:
    throttle = Throttle(0.05)
    started = time.monotonic()
    for _ in range(3):
        await throttle.wait()
    assert time.monotonic() - started >= 0.1


def test_json_store_round_trips_and_defaults(tmp_path: Path) -> None:
    store = JsonStore(tmp_path / "run")
    assert store.read(CLIPS) is None
    store.write(CLIPS, clips("a", None))
    assert store.read(CLIPS) == clips("a", None)


def test_episode_dir_is_readable(tmp_path: Path) -> None:
    found = episode().model_copy(update={"external_id": "/user/joki%C4%87a-1/"})
    assert episode_dir(tmp_path, found) == tmp_path / "mixcloud" / "user__jokića-1"


def test_registry_finds_sources_by_name_and_url() -> None:
    source = FakeSource()
    registry = SourceRegistry([source])
    assert registry.by_name("fake") is source
    assert registry.for_url("fake://x") is source
    with pytest.raises(UnsupportedSourceError):
        registry.by_name("other")
    with pytest.raises(UnsupportedSourceError):
        registry.for_url("https://example.com")


def test_params_overrides_skip_unset_values() -> None:
    params = AnalysisParams().with_overrides(step_s=15, clip_s=None, min_hits=3)
    assert (params.step_s, params.clip_s, params.aggregation.min_hits) == (15, 12, 3)


def test_json_store_leaves_no_partial_files_behind(tmp_path: Path) -> None:
    store = JsonStore(tmp_path)
    store.write(CLIPS, clips("a"))
    store.write(CLIPS, clips("b"))
    assert [p.name for p in tmp_path.iterdir()] == ["clips.json"]


async def test_probe_duration_is_none_when_container_has_none(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    async def ffprobe_without_duration(*_command: str) -> bytes:
        return b"N/A\n"

    monkeypatch.setattr(ffmpeg, "_run", ffprobe_without_duration)
    assert await probe_duration(tmp_path / "stream.webm") is None


def test_shazam_http_leaves_retrying_to_our_recognizer() -> None:
    assert create_shazam_http().retry_options.attempts == 1


async def test_context_asks_the_index_before_shazam(settings: Settings) -> None:
    async with open_context(settings) as context:
        assert isinstance(context.recognizer, LocalFirst)
        assert context.recognizer.name == ShazamRecognizer.name
        assert len(context.index) == 0


def test_rate_limit_waits_as_long_as_retry_after_asks() -> None:
    request = httpx.Request("GET", "https://example.com")
    response = httpx.Response(429, headers={"Retry-After": "30"}, request=request)
    error = httpx.HTTPStatusError("limited", request=request, response=response)
    assert is_retryable(error) == 30.0


async def test_links_go_to_the_most_specific_source(settings: Settings, audio_file: Path) -> None:
    async with open_context(settings) as context:
        chosen = [
            context.sources.for_url(url).name
            for url in (
                "https://www.mixcloud.com/a/b/",
                "https://www.youtube.com/watch?v=x",
                str(audio_file),
            )
        ]
    assert chosen == ["mixcloud", "ytdlp", "local"]
