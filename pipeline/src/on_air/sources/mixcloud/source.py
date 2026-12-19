import logging
from collections.abc import AsyncIterator
from pathlib import Path
from urllib.parse import urlparse

import httpx

from on_air.audio.download import download_audio
from on_air.domain.models import Episode, ReferenceTrack
from on_air.sources.base import ReferenceUnavailableError
from on_air.sources.mixcloud.client import MixcloudClient
from on_air.sources.mixcloud.mapping import (
    HOSTS,
    SOURCE_NAME,
    key_from_url,
    to_episode,
    to_reference_tracks,
)

LOG = logging.getLogger(__name__)


class MixcloudSource:
    name = SOURCE_NAME

    def __init__(self, client: MixcloudClient) -> None:
        self._client = client

    def handles(self, url: str) -> bool:
        return urlparse(url).hostname in HOSTS

    async def episode(self, url: str) -> Episode:
        return to_episode(await self._client.cloudcast(key_from_url(url)))

    async def account_episodes(self, account: str) -> AsyncIterator[Episode]:
        async for cloudcast in self._client.user_cloudcasts(account):
            try:
                found = to_episode(cloudcast)
            except KeyError, TypeError, ValueError:
                # An upload still processing can lack its length or date.
                LOG.warning(
                    "mixcloud_cloudcast_skipped", extra={"key": cloudcast.get("key")}, exc_info=True
                )
                continue
            yield found

    async def reference_tracklist(self, episode: Episode) -> list[ReferenceTrack]:
        try:
            return to_reference_tracks(await self._client.sections(episode.external_id))
        except (httpx.HTTPError, ValueError, KeyError, AttributeError, TypeError) as error:
            raise ReferenceUnavailableError(episode.external_id) from error

    async def audio(self, episode: Episode, target_dir: Path) -> Path:
        return await download_audio(episode.url, target_dir)
