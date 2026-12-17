import asyncio
import logging
from collections.abc import AsyncIterator, Awaitable
from pathlib import Path
from typing import Protocol
from urllib.parse import urlparse

from pydantic import ValidationError
from yt_dlp import YoutubeDL
from yt_dlp.extractor import gen_extractor_classes
from yt_dlp.utils import DownloadError

from audio_scraper.audio.download import download_audio
from audio_scraper.domain.models import Episode, ReferenceTrack
from audio_scraper.sources.base import ReferenceUnavailableError
from audio_scraper.sources.ytdlp.mapping import Info, is_dated, to_episode, to_reference_tracks

LOG = logging.getLogger(__name__)


class Extract(Protocol):
    def __call__(self, url: str, *, flat: bool) -> Awaitable[Info]: ...


# Channels hold tabs, tabs hold playlists: deep enough for those, short of looping forever.
MAX_DEPTH = 3
_EXTRACTORS = [ie for ie in gen_extractor_classes() if ie.ie_key() != "Generic"]


async def extract_info(url: str, *, flat: bool) -> Info:
    options = {
        "quiet": True,
        "skip_download": True,
        "extract_flat": "in_playlist" if flat else False,
    }
    with YoutubeDL(options) as client:
        info = await asyncio.to_thread(client.extract_info, url, download=False)
        return client.sanitize_info(info)


class YtDlpSource:
    """Any site yt-dlp has its own extractor for. An account is a channel or playlist URL."""

    name = "ytdlp"

    def __init__(self, extract: Extract = extract_info) -> None:
        self._extract = extract

    def handles(self, url: str) -> bool:
        if urlparse(url).scheme not in {"http", "https"}:
            return False
        return any(extractor.suitable(url) for extractor in _EXTRACTORS)

    async def episode(self, url: str) -> Episode:
        return to_episode(await self._extract(url, flat=False))

    async def account_episodes(self, account: str) -> AsyncIterator[Episode]:
        async for episode in self._walk(await self._extract(account, flat=True), MAX_DEPTH):
            yield episode

    async def reference_tracklist(self, episode: Episode) -> list[ReferenceTrack]:
        try:
            return to_reference_tracks(await self._extract(episode.url, flat=False))
        except (DownloadError, ValidationError, KeyError, TypeError, AttributeError) as error:
            raise ReferenceUnavailableError(episode.url) from error

    async def audio(self, episode: Episode, target_dir: Path) -> Path:
        return await download_audio(episode.url, target_dir)

    async def _walk(self, listing: Info, depth: int) -> AsyncIterator[Episode]:
        """A flat listing names entries cheaply; an entry without a date, or one that is a
        playlist itself, is looked up in full."""
        for entry in listing.get("entries") or ():
            if entry and is_dated(entry) and entry.get("_type") != "playlist":
                if found := _listed(entry):
                    yield found
            elif entry and depth and (url := entry.get("webpage_url") or entry.get("url")):
                try:
                    full = await self._extract(url, flat=True)
                except DownloadError:
                    # Private, removed or blocked entries are common in channels; skip them.
                    LOG.warning("ytdlp_entry_skipped", extra={"url": url}, exc_info=True)
                    continue
                if full.get("entries") is not None:
                    async for episode in self._walk(full, depth - 1):
                        yield episode
                elif found := _listed(full):
                    yield found


def _listed(info: Info) -> Episode | None:
    """One malformed entry must not cost the rest of the listing."""
    try:
        return to_episode(info)
    except KeyError, TypeError, ValueError:
        LOG.warning("ytdlp_entry_malformed", extra={"id": info.get("id")}, exc_info=True)
        return None
