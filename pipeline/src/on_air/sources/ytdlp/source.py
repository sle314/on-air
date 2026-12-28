import asyncio
import logging
from collections.abc import AsyncIterator, Awaitable
from functools import partial
from pathlib import Path
from typing import Protocol
from urllib.parse import urlparse

from pydantic import JsonValue, TypeAdapter
from yt_dlp import YoutubeDL
from yt_dlp.extractor import gen_extractor_classes
from yt_dlp.utils import DownloadError

from on_air.audio.download import SITE_EXTRACTORS, download_audio
from on_air.domain.models import Episode, ReferenceTrack
from on_air.sources.base import ReferenceUnavailableError
from on_air.sources.ytdlp.mapping import (
    FirstSeen,
    Info,
    infos,
    is_dated,
    text,
    to_episode,
    to_reference_tracks,
)
from on_air.throttle import Throttle

LOG = logging.getLogger(__name__)


class Extract(Protocol):
    def __call__(self, url: str, *, flat: bool) -> Awaitable[Info]: ...


# Channels hold tabs, tabs hold playlists: deep enough for those, short of looping forever.
MAX_DEPTH = 3
# A channel walk looks up many pages one after another; sites throttle or ban bursts of them.
WALK_INTERVAL_S = 1.0
LIVE = frozenset({"is_live", "is_upcoming"})
_EXTRACTORS = [ie for ie in gen_extractor_classes() if ie.ie_key() != "Generic"]
_INFO = TypeAdapter(dict[str, JsonValue])


def extract_options(*, flat: bool) -> dict[str, object]:
    return {
        "quiet": True,
        "skip_download": True,
        "extract_flat": "in_playlist" if flat else False,
        # A listing is a playlist; one episode's page must not turn into the playlist it's in.
        "noplaylist": not flat,
        "allowed_extractors": SITE_EXTRACTORS,
    }


async def extract_info(url: str, *, flat: bool) -> Info:
    with YoutubeDL(extract_options(flat=flat)) as client:
        info = await asyncio.to_thread(client.extract_info, url, download=False)
        return _INFO.validate_python(client.sanitize_info(info))


class YtDlpSource:
    """Any site yt-dlp has its own extractor for. An account is a channel or playlist URL."""

    name = "ytdlp"
    newest_first = False

    def __init__(
        self,
        extract: Extract = extract_info,
        throttle: Throttle | None = None,
        first_seen: FirstSeen | None = None,
    ) -> None:
        self._extract = extract
        self._throttle = throttle or Throttle(WALK_INTERVAL_S)
        self._first_seen = first_seen
        self._last_info: Info = {}
        self._last_urls: frozenset[str] = frozenset()

    def handles(self, url: str) -> bool:
        if urlparse(url).scheme not in {"http", "https"}:
            return False
        return any(extractor.suitable(url) for extractor in _EXTRACTORS)

    async def episode(self, url: str) -> Episode:
        return to_episode(await self._full(url), self._first_seen)

    async def account_episodes(self, account: str) -> AsyncIterator[Episode]:
        async for episode in self._walk(await self._listing(account), MAX_DEPTH):
            yield episode

    async def reference_tracklist(self, episode: Episode) -> list[ReferenceTrack]:
        try:
            return to_reference_tracks(await self._full(episode.url))
        except (DownloadError, ValueError) as error:
            raise ReferenceUnavailableError(episode.url) from error

    async def audio(self, episode: Episode, target_dir: Path) -> Path:
        return await download_audio(episode.url, target_dir, await self._full(episode.url))

    async def _full(self, url: str) -> Info:
        """Analysing an episode asks for it, its audio and its tracklist in turn, so the last
        one looked up is kept rather than read from the site three times."""
        if url not in self._last_urls:
            info = await self._extract(url, flat=False)
            self._last_info = info
            self._last_urls = frozenset({url, text(info, "webpage_url") or url})
        if _is_live(self._last_info):
            msg = f"{url} is a live stream"
            raise DownloadError(msg)
        return self._last_info

    async def _listing(self, url: str) -> Info:
        return await self._throttle.paced(partial(self._extract, url, flat=True), _refused)

    async def _walk(self, listing: Info, depth: int) -> AsyncIterator[Episode]:
        """A flat listing names entries cheaply; an entry without a date, or one that is a
        playlist itself, is looked up in full."""
        for entry in infos(listing, "entries"):
            if _is_live(entry):
                continue
            if is_dated(entry) and entry.get("_type") != "playlist":
                if found := self._listed(entry):
                    yield found
            elif depth and (url := text(entry, "webpage_url") or text(entry, "url")):
                try:
                    full = await self._listing(url)
                except DownloadError:
                    # Private, removed or blocked entries are common in channels; skip them.
                    LOG.warning("ytdlp_entry_skipped", extra={"url": url}, exc_info=True)
                    continue
                if full.get("entries") is not None:
                    async for episode in self._walk(full, depth - 1):
                        yield episode
                elif not _is_live(full) and (found := self._listed(full)):
                    yield found

    def _listed(self, info: Info) -> Episode | None:
        """One malformed entry must not cost the rest of the listing."""
        try:
            return to_episode(_with_extractor(info), self._first_seen)
        except ValueError:
            LOG.warning("ytdlp_entry_malformed", extra={"id": info.get("id")}, exc_info=True)
            return None


def _with_extractor(info: Info) -> Info:
    """A flat entry may not name its extractor; the first that handles its address is the one
    yt-dlp would use, so the episode gets the source it gets when looked up by that address."""
    if text(info, "extractor_key") or text(info, "ie_key"):
        return info
    url = text(info, "webpage_url") or text(info, "url")
    found = next((ie.ie_key() for ie in _EXTRACTORS if url and ie.suitable(url)), None)
    return {**info, "ie_key": found} if found else info


def _is_live(info: Info) -> bool:
    return bool(info.get("is_live")) or text(info, "live_status") in LIVE


def _refused(error: Exception) -> bool:
    return isinstance(error, DownloadError) and "HTTP Error 429" in str(error)
