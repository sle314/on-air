import asyncio
import hashlib
import logging
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import unquote, urlparse

from on_air.audio.ffmpeg import FFmpegError, probe_duration, probe_title
from on_air.domain.models import Episode, ReferenceTrack

AUDIO_SUFFIXES = frozenset(
    {".aac", ".aiff", ".flac", ".m4a", ".mkv", ".mp3", ".mp4", ".ogg", ".opus", ".wav", ".webm"}
)
LOG = logging.getLogger(__name__)


class LocalSource:
    """Audio files on disk. An account is a folder; an episode's id comes from its content,
    so renaming or moving the file keeps its results."""

    name = "local"
    newest_first = False

    def handles(self, url: str) -> bool:
        parsed = urlparse(url)
        return parsed.scheme == "file" or (not parsed.scheme and _path(url).is_file())

    async def episode(self, url: str) -> Episode:
        path = _path(url)
        digest, modified = await asyncio.to_thread(_identity, path)
        return Episode(
            source=self.name,
            external_id=digest,
            url=path.as_uri(),
            title=await probe_title(path) or path.stem,
            published_at=modified,
            duration_s=round(await probe_duration(path) or 0),
        )

    async def account_episodes(self, account: str) -> AsyncIterator[Episode]:
        for path in await asyncio.to_thread(_audio_files, Path(account)):
            try:
                yield await self.episode(str(path))
            except FFmpegError, OSError:
                LOG.warning("local_file_skipped", extra={"path": str(path)}, exc_info=True)

    async def reference_tracklist(self, episode: Episode) -> list[ReferenceTrack]:  # noqa: ARG002
        return []

    async def audio(self, episode: Episode, target_dir: Path) -> Path:  # noqa: ARG002
        return _path(episode.url)


def _audio_files(folder: Path) -> list[Path]:
    paths = sorted(folder.expanduser().iterdir())
    return [path for path in paths if path.suffix.lower() in AUDIO_SUFFIXES]


def _identity(path: Path) -> tuple[str, datetime]:
    return content_id(path), datetime.fromtimestamp(path.stat().st_mtime, UTC)


def content_id(path: Path) -> str:
    """A hash of the whole file: recordings of equal length often share their size and
    silent edges, so a sample of the file is not enough."""
    with path.open("rb") as file:
        return hashlib.file_digest(file, "blake2b").hexdigest()[:16]


def _path(url: str) -> Path:
    parsed = urlparse(url)
    raw = unquote(parsed.path) if parsed.scheme == "file" else url
    return Path(raw).expanduser().resolve()
