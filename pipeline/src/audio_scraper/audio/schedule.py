from typing import Self

from audio_scraper.domain.models import Model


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
