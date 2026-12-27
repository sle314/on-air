"""Songs' covers from the Cover Art Archive: the front of the song's single, else of the studio
album or EP it first came out on, found through the song's MusicBrainz recording."""

import logging
from collections.abc import Iterable
from functools import partial
from typing import Protocol

import httpx
from pydantic import Field, ValidationError

from on_air.answers import Lenient, Record, as_record
from on_air.catalog.facts import SongCover, SongFacts
from on_air.catalog.musicbrainz import SERVICE as MUSICBRAINZ
from on_air.http import named_client_headers, paced_request_json
from on_air.storage import CAA_RELEASE_GROUPS, MB_RECORDING_RELEASES, Autosave, JsonStore
from on_air.throttle import Throttle

LOG = logging.getLogger(__name__)

SERVICE = "coverartarchive"
API = "https://coverartarchive.org"
# The archive publishes no limit; one request a second is a cautious guess.
INTERVAL_S = 1.0
# The order a song's releases are tried in. A group with a secondary type (a compilation, a
# live album, a remix) is never the song's own release.
KINDS = ("Single", "Album", "EP")
THUMBNAIL = "500"


class ReleaseLookups(Protocol):
    async def recording_releases(self, mbid: str) -> list[Record]: ...


class CoverLookups(Protocol):
    async def release_group(self, group_id: str) -> Record | None: ...


class CoverArtArchive:
    def __init__(self, http: httpx.AsyncClient, throttle: Throttle) -> None:
        self._http = http
        self._throttle = throttle

    async def release_group(self, group_id: str) -> Record | None:
        """The group's images, or None when it has none."""
        try:
            return as_record(
                await paced_request_json(
                    self._throttle,
                    self._http,
                    "GET",
                    f"{API}/release-group/{group_id}",
                    headers=named_client_headers(),
                )
            )
        except httpx.HTTPStatusError as error:
            if error.response.status_code == httpx.codes.NOT_FOUND:
                return None
            raise


class _Group(Lenient):
    id: str
    primary_type: str | None = Field(None, alias="primary-type")
    secondary_types: list[str] = Field(default_factory=list, alias="secondary-types")


class _Release(Lenient):
    when: str | None = Field(None, alias="date")
    group: _Group = Field(alias="release-group")


class _Image(Lenient):
    front: bool = False
    image: str
    thumbnails: dict[str, str] = Field(default_factory=dict)


class _Images(Lenient):
    images: list[_Image] = Field(default_factory=list)


class ReleaseCovers:
    """Each song's cover, by its MusicBrainz recording. Answers are saved as they come;
    without lookups (offline) only saved ones are used."""

    def __init__(
        self, store: JsonStore, releases: ReleaseLookups | None, covers: CoverLookups | None
    ) -> None:
        self._store = store
        self._releases = releases
        self._covers = covers
        self.complete = True

    async def song_covers(self, songs: Iterable[SongFacts]) -> dict[str, SongCover]:
        releases = self._store.read_cache(MB_RECORDING_RELEASES) or {}
        groups = self._store.read_cache(CAA_RELEASE_GROUPS) or {}
        recordings = sorted({mbid for song in songs if (mbid := song.ids.get(MUSICBRAINZ))})
        if self._releases and self._covers:
            await self._refresh(self._releases, self._covers, recordings, releases, groups)
        found = {}
        for mbid in recordings:
            for group_id in release_groups(releases.get(mbid, [])):
                if group_id not in groups:
                    break
                if cover := _cover(group_id, groups[group_id]):
                    found[f"{MUSICBRAINZ}:{mbid}"] = cover
                    break
        return found

    async def _refresh(
        self,
        lookups: ReleaseLookups,
        archive: CoverLookups,
        recordings: list[str],
        releases: dict[str, list[Record]],
        groups: dict[str, Record | None],
    ) -> None:
        """Asks each recording's releases, then its groups' covers in turn until one has a
        front; a failed request stops the round, to be asked again next load."""
        try:
            with Autosave(partial(self._store.write, MB_RECORDING_RELEASES, releases)) as saved:
                for mbid in recordings:
                    if mbid not in releases:
                        releases[mbid] = [
                            _slim(raw) for raw in await lookups.recording_releases(mbid)
                        ]
                        saved.changed()
            with Autosave(partial(self._store.write, CAA_RELEASE_GROUPS, groups)) as saved:
                for mbid in recordings:
                    for group_id in release_groups(releases[mbid]):
                        if group_id not in groups:
                            groups[group_id] = await archive.release_group(group_id)
                            saved.changed()
                        if _cover(group_id, groups[group_id]):
                            break
        except httpx.HTTPError, ValidationError, TypeError:
            LOG.warning("song_covers_skipped", exc_info=True)
            self.complete = False


def release_groups(releases: Iterable[Record]) -> list[str]:
    """The song's own release groups, in the order their covers are tried: by kind, then by
    when each first came out, an undated one last."""
    first: dict[str, tuple[int, str]] = {}
    for raw in releases:
        try:
            release = _Release.model_validate(raw)
        except ValidationError:
            continue
        group = release.group
        if group.secondary_types or group.primary_type not in KINDS:
            continue
        # "~" sorts after digits.
        rank = (KINDS.index(group.primary_type), release.when or "~")
        first[group.id] = min(first.get(group.id, rank), rank)
    return sorted(first, key=lambda group_id: (first[group_id], group_id))


def _slim(raw: Record) -> Record:
    """Only what picking a group needs: a recording can be on hundreds of releases."""
    group = raw.get("release-group")
    kept = ("id", "primary-type", "secondary-types")
    return {
        "date": raw.get("date"),
        "release-group": {key: group.get(key) for key in kept if key in group}
        if isinstance(group, dict)
        else None,
    }


def _cover(group_id: str, raw: Record | None) -> SongCover | None:
    if raw is None:
        return None
    try:
        images = _Images.model_validate(raw).images
    except ValidationError:
        LOG.warning("cover_art_unreadable", extra={"group": group_id}, exc_info=True)
        return None
    front = next((image for image in images if image.front), None)
    if front is None:
        return None
    url = front.thumbnails.get(THUMBNAIL) or front.image
    return SongCover(
        url=url.replace("http://", "https://", 1),
        page_url=f"https://musicbrainz.org/release-group/{group_id}",
        source=SERVICE,
    )
