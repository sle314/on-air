import asyncio
import logging
from collections.abc import Mapping
from pathlib import Path

from yt_dlp import YoutubeDL
from yt_dlp.utils import DownloadError, match_filter_func

LOG = logging.getLogger(__name__)

# A live stream never ends, so its download never would either.
NOT_LIVE = match_filter_func("!is_live")
# Only a site's own extractor: the generic one fetches any address a listing names.
SITE_EXTRACTORS = ["default", "-generic"]


def downloaded(audio: Path, audio_dir: Path) -> bool:
    """Audio we downloaded ourselves, ours to delete: never a user's own file."""
    return audio.resolve().is_relative_to(audio_dir.resolve())


async def download_audio(
    url: str, target_dir: Path, info: Mapping[str, object] | None = None
) -> Path:
    """Downloads from info already looked up when given, so the page isn't read again."""
    return await asyncio.to_thread(_download, url, target_dir, info)


def download_options(target_dir: Path) -> dict[str, object]:
    return {
        "format": "bestaudio/best",
        "outtmpl": str(target_dir / "%(extractor)s" / "%(id)s.%(ext)s"),
        "quiet": True,
        "noprogress": True,
        "noplaylist": True,
        "match_filter": NOT_LIVE,
        "allowed_extractors": SITE_EXTRACTORS,
    }


def _download(url: str, target_dir: Path, info: Mapping[str, object] | None) -> Path:
    with YoutubeDL(download_options(target_dir)) as downloader:
        result = None
        if info is not None:
            try:
                result = downloader.process_ie_result(dict(info), download=True)
            except DownloadError:
                # Addresses in an earlier lookup expire; a fresh one is tried below.
                LOG.info("download_info_stale", extra={"url": url}, exc_info=True)
                result = None
        if result is None:
            result = downloader.extract_info(url, download=True)
        path = Path(downloader.prepare_filename(result))
    if not path.exists():
        msg = f"nothing was downloaded from {url}; a live stream is skipped"
        raise DownloadError(msg)
    return path
