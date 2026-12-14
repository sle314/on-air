from collections.abc import AsyncIterator
from pathlib import Path
from typing import Protocol

from audio_scraper.domain.models import Episode, ReferenceTrack


class ReferenceUnavailableError(RuntimeError):
    pass


class Source(Protocol):
    name: str

    def handles(self, url: str) -> bool: ...

    async def episode(self, url: str) -> Episode: ...

    def account_episodes(self, account: str) -> AsyncIterator[Episode]: ...

    async def reference_tracklist(self, episode: Episode) -> list[ReferenceTrack]: ...

    async def audio(self, episode: Episode, target_dir: Path) -> Path: ...
