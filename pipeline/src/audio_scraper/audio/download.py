import asyncio
from pathlib import Path

from yt_dlp import YoutubeDL


async def download_audio(url: str, target_dir: Path) -> Path:
    return await asyncio.to_thread(_download, url, target_dir)


def _download(url: str, target_dir: Path) -> Path:
    options = {
        "format": "bestaudio/best",
        "outtmpl": str(target_dir / "%(extractor)s" / "%(id)s.%(ext)s"),
        "quiet": True,
        "noprogress": True,
    }
    with YoutubeDL(options) as downloader:
        info = downloader.extract_info(url, download=True)
        return Path(downloader.prepare_filename(info))
