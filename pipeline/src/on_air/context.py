from collections.abc import AsyncGenerator, Mapping
from contextlib import AsyncExitStack, asynccontextmanager
from dataclasses import dataclass

import httpx
from aiohttp_retry import ExponentialRetry
from shazamio import HTTPClient, Shazam

from on_air.catalog.apple import AppleArtists
from on_air.catalog.cover_art import INTERVAL_S as COVER_ART_INTERVAL_S
from on_air.catalog.cover_art import CoverArtArchive, ReleaseCovers
from on_air.catalog.deezer import INTERVAL_S as DEEZER_INTERVAL_S
from on_air.catalog.deezer import Deezer, DeezerImages
from on_air.catalog.discogs import INTERVAL_S as DISCOGS_INTERVAL_S
from on_air.catalog.discogs import Discogs, DiscogsLookups, create_discogs_client
from on_air.catalog.discogs_artists import DiscogsArtists
from on_air.catalog.facts import FactSources
from on_air.catalog.musicbrainz_api import MusicBrainz
from on_air.catalog.pictures import ArtistPictures
from on_air.catalog.shazam import ShazamDetails
from on_air.catalog.wikidata_countries import WikidataCountries
from on_air.catalog.wikimedia import Wikimedia, WikimediaImages
from on_air.config import Settings
from on_air.fingerprint.index import FingerprintIndex
from on_air.http import create_client
from on_air.recognition.base import Recognizer
from on_air.recognition.local import IndexRecognizer, LocalFirst
from on_air.recognition.shazam import ShazamRecognizer
from on_air.services.first_seen import FirstSeenDates
from on_air.services.musicbrainz import MusicBrainzFacts
from on_air.sources.local import LocalSource
from on_air.sources.mixcloud.client import MixcloudClient
from on_air.sources.mixcloud.source import MixcloudSource
from on_air.sources.registry import SourceRegistry
from on_air.sources.ytdlp.source import YtDlpSource
from on_air.storage import JsonStore
from on_air.throttle import SharedPace, Throttle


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
    settings: Settings, store: JsonStore, chosen: Mapping[str, str]
) -> AsyncGenerator[tuple[ShazamDetails, AppleArtists, FactSources]]:
    async with _clients() as (http, shazam), AsyncExitStack() as stack:
        discogs = None
        if token := settings.discogs_token:
            discogs_http = await stack.enter_async_context(
                create_discogs_client(token.get_secret_value())
            )
            discogs = Discogs(discogs_http, Throttle(DISCOGS_INTERVAL_S))
        yield (
            ShazamDetails(shazam, shazam_throttle(settings)),
            AppleArtists(http, Throttle(APPLE_INTERVAL_S)),
            fact_sources(store, http, chosen, discogs),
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
    store: JsonStore,
    http: httpx.AsyncClient | None,
    chosen: Mapping[str, str] | None = None,
    discogs: DiscogsLookups | None = None,
) -> FactSources:
    """The services song facts and covers, artist photos and places come from; the only place
    that names them. Without a client, only their saved answers are used. chosen are
    MusicBrainz artists picked by hand, by folded name; discogs, when a token is set, finds
    artists none of the others know."""
    # One client for facts and covers, so the two share MusicBrainz's pace.
    lookups = MusicBrainz(http, Throttle(MUSICBRAINZ_INTERVAL_S)) if http else None
    musicbrainz = MusicBrainzFacts(store, lookups, chosen)
    archive = CoverArtArchive(http, Throttle(COVER_ART_INTERVAL_S)) if http else None
    # One client for photos and places, so the two share Wikimedia's pace.
    wikimedia = Wikimedia(http, Throttle(WIKIMEDIA_INTERVAL_S)) if http else None
    deezer = Deezer(http, Throttle(DEEZER_INTERVAL_S)) if http else None
    return FactSources(
        songs=musicbrainz,
        artists=musicbrainz,
        images=ArtistPictures(
            WikimediaImages(store, wikimedia), DeezerImages(store, wikimedia, deezer)
        ),
        countries=WikidataCountries(store, wikimedia),
        items=DiscogsArtists(store, discogs, wikimedia),
        covers=ReleaseCovers(store, lookups, archive),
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
