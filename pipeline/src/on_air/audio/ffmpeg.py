import asyncio
import json
from pathlib import Path

import numpy as np

CLIP_SAMPLE_RATE = 16_000


class FFmpegError(RuntimeError):
    pass


async def probe_duration(path: Path) -> float | None:
    output = await _run(
        "ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)
    )
    try:
        return float(output)
    except ValueError:
        # ffprobe prints "N/A" when the container does not record a duration.
        return None


async def probe_title(path: Path) -> str | None:
    """MP3 and M4A keep tags on the file, Ogg and FLAC on the audio stream: read both.
    Vorbis comment names keep the case the tagger wrote, often TITLE."""
    entries = "format_tags=title:stream_tags=title"
    output = json.loads(
        await _run("ffprobe", "-v", "error", "-show_entries", entries, "-of", "json", str(path))
    )
    tagged = [output.get("format", {}), *output.get("streams", [])]
    tags = (tag for part in tagged for tag in part.get("tags", {}).items())
    return next((value for name, value in tags if name.lower() == "title"), None)


async def extract_clip(path: Path, offset_s: float, length_s: float) -> bytes:
    return await _run(
        "ffmpeg", "-v", "error", "-ss", str(offset_s), "-t", str(length_s), "-i", str(path),
        "-ac", "1", "-ar", str(CLIP_SAMPLE_RATE), "-f", "flac", "pipe:1",
    )  # fmt: skip


async def decode_samples(clip: bytes) -> np.ndarray:
    """Decodes with ffmpeg: a clip written to a pipe records no length, which trips other
    decoders."""
    raw = await _run(
        "ffmpeg", "-v", "error", "-i", "pipe:0", "-ac", "1", "-ar", str(CLIP_SAMPLE_RATE),
        "-f", "f32le", "pipe:1", stdin=clip,
    )  # fmt: skip
    return np.frombuffer(raw, dtype=np.float32)


async def _run(*command: str, stdin: bytes | None = None) -> bytes:
    process = await asyncio.create_subprocess_exec(
        *command,
        stdin=asyncio.subprocess.PIPE if stdin is not None else None,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    stdout, stderr = await process.communicate(stdin)
    if process.returncode:
        raise FFmpegError(stderr.decode(errors="replace").strip())
    return stdout
