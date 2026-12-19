from collections.abc import AsyncGenerator, Mapping
from contextlib import asynccontextmanager
from dataclasses import dataclass

import httpx
from aiohttp_retry import ExponentialRetry
from shazamio import HTTPClient, Shazam

from audio_scraper.catalog.apple import AppleArtists
from audio_scraper.catalog.facts import FactSources
from audio_scraper.catalog.musicbrainz_api import MusicBrainz
from audio_scraper.catalog.overrides import ArtistOverrides
from audio_scraper.catalog.shazam import ShazamDetails
from audio_scraper.catalog.wikimedia import Wikimedia, WikimediaImages
from audio_scraper.config import Settings
from audio_scraper.fingerprint.index import FingerprintIndex
from audio_scraper.http import create_client
from audio_scraper.recognition.base import Recognizer
from audio_scraper.recognition.local import IndexRecognizer, LocalFirst
from audio_scraper.recognition.shazam import ShazamRecognizer
from audio_scraper.services.first_seen import FirstSeenDates
from audio_scraper.services.musicbrainz import MusicBrainzFacts
from audio_scraper.sources.local import LocalSource
from audio_scraper.sources.mixcloud.client import MixcloudClient
from audio_scraper.sources.mixcloud.source import MixcloudSource
from audio_scraper.sources.registry import SourceRegistry
from audio_scraper.sources.ytdlp.source import YtDlpSource
from audio_scraper.storage import JsonStore
from audio_scraper.throttle import SharedPace, Throttle


@dataclass(frozen=True, slots=True)
class Context:
    settings: Settings
    sources: SourceRegistry
    recognizer: Recognizer
    index: FingerprintIndex


def create_shazam_http() -> HTTPClient:
    """Our recognizer retries with backoff; shazamio's own 20 retries would multiply it."""
    return HTTPClient(retry_options=ExponentialRetry(attempts=1))


@asynccontextmanager
async def _clients() -> AsyncGenerator[tuple[httpx.AsyncClient, Shazam]]:
    shazam_http = create_shazam_http()
    async with create_client() as http, shazam_http, Shazam(http_client=shazam_http) as shazam:
        yield http, shazam


@asynccontextmanager
async def open_catalog(
    settings: Settings, store: JsonStore
) -> AsyncGenerator[tuple[ShazamDetails, AppleArtists, FactSources]]:
    async with _clients() as (http, shazam):
        yield (
            ShazamDetails(shazam, shazam_throttle(settings)),
            AppleArtists(http, Throttle(APPLE_INTERVAL_S)),
            fact_sources(store, http, ArtistOverrides.load(settings.artists_file).musicbrainz),
        )


def shazam_throttle(settings: Settings) -> Throttle:
    """Shared by recognition and song details, which a backfill and a load may run at once."""
    pace = SharedPace(settings.pace_dir / "shazam")
    return Throttle(settings.recognizer_interval_s, shared=pace)


WIKIMEDIA_INTERVAL_S = 1.0
# Apple's free lookup refuses more than about 20 requests a minute.
APPLE_INTERVAL_S = 3.0
# Mixcloud rate-limits its API without publishing the limit; one a second is a cautious guess.
MIXCLOUD_INTERVAL_S = 1.0
# MusicBrainz allows one request a second from each client.
MUSICBRAINZ_INTERVAL_S = 1.0


def fact_sources(
    store: JsonStore, http: httpx.AsyncClient | None, chosen: Mapping[str, str] | None = None
) -> FactSources:
    """The services song facts and artist photos come from; the only place that names them.
    Without a client, only their saved answers are used. chosen are MusicBrainz artists
    picked by hand, by folded name."""
    musicbrainz = MusicBrainzFacts(
        store, MusicBrainz(http, Throttle(MUSICBRAINZ_INTERVAL_S)) if http else None, chosen
    )
    return FactSources(
        songs=musicbrainz,
        artists=musicbrainz,
        images=WikimediaImages(
            store, Wikimedia(http, Throttle(WIKIMEDIA_INTERVAL_S)) if http else None
        ),
    )


@asynccontextmanager
async def open_context(settings: Settings) -> AsyncGenerator[Context]:
    index = FingerprintIndex.load(settings.index_dir, settings.index_min_score)
    async with _clients() as (http, shazam):
        remote = ShazamRecognizer(shazam, shazam_throttle(settings))
        yield Context(
            settings=settings,
            # The first source that handles a link wins, so the specific ones come first.
            sources=SourceRegistry(
                [
                    MixcloudSource(MixcloudClient(http, Throttle(MIXCLOUD_INTERVAL_S))),
                    YtDlpSource(
                        first_seen=FirstSeenDates(settings.runs_dir, settings.listings_dir)
                    ),
                    LocalSource(),
                ]
            ),
            recognizer=_local_first(index, remote, settings),
            index=index,
        )


def _local_first(index: FingerprintIndex, remote: Recognizer, settings: Settings) -> LocalFirst:
    """A recording the audit finds wrong is dropped, so it stops answering for that song."""
    local = IndexRecognizer(index)
    return LocalFirst(local, remote, settings.index_audit_every, on_disagreement=local.forget)
