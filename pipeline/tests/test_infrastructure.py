from pathlib import Path

import pytest
from shazamio_core import Recognizer

from audio_scraper.audio import ffmpeg
from audio_scraper.audio.ffmpeg import FFmpegError, extract_clip, probe_duration
from audio_scraper.audio.schedule import ClipSchedule
from audio_scraper.config import Settings
from audio_scraper.context import create_shazam_http, open_context
from audio_scraper.params import AnalysisParams
from audio_scraper.recognition.local import LocalFirst
from audio_scraper.recognition.shazam import ShazamRecognizer
from tests.conftest import TONE_SECONDS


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


def test_params_overrides_skip_unset_values() -> None:
    params = AnalysisParams().with_overrides(step_s=15, clip_s=None, min_hits=3)
    assert (params.step_s, params.clip_s, params.aggregation.min_hits) == (15, 12, 3)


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
