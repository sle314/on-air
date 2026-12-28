from collections.abc import AsyncIterator
from pathlib import Path
from typing import Protocol

from on_air.domain.models import Episode, ReferenceTrack


class ReferenceUnavailableError(RuntimeError):
    pass


class Source(Protocol):
    name: str
    # Whether account_episodes lists the newest upload first, so a listing can stop at the
    # first episode it already has.
    newest_first: bool

    def handles(self, url: str) -> bool: ...

    async def episode(self, url: str) -> Episode: ...

    def account_episodes(self, account: str) -> AsyncIterator[Episode]: ...

    async def reference_tracklist(self, episode: Episode) -> list[ReferenceTrack]: ...

    async def audio(self, episode: Episode, target_dir: Path) -> Path: ...
