from pathlib import Path
from typing import Self

from audio_scraper.audio.ffmpeg import probe_duration
from audio_scraper.domain.models import Model
from audio_scraper.params import AnalysisParams


class ClipSchedule(Model):
    offsets: tuple[float, ...]
    clip_s: float
    stride: int = 1

    @classmethod
    def spanning(cls, duration_s: float, step_s: float, clip_s: float, stride: int = 1) -> Self:
        last_start = max(duration_s - clip_s, 0.0)
        count = int(last_start // step_s) + 1
        offsets = tuple(n * step_s for n in range(count))
        return cls(offsets=offsets, clip_s=clip_s, stride=stride)

    @classmethod
    async def for_audio(cls, audio: Path, listed_s: float, params: AnalysisParams) -> Self:
        """Spans the audio file's own length, or the listed one when the file doesn't say."""
        duration_s = await probe_duration(audio) or listed_s
        return cls.spanning(duration_s, params.step_s, params.clip_s, params.stride)
