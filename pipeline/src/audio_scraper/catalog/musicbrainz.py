import asyncio
import logging
from collections.abc import Iterable
from dataclasses import dataclass, field
from typing import Protocol

import httpx
from pydantic import BaseModel, ConfigDict, Field, JsonValue

from audio_scraper.catalog.countries import GONE_STATES
from audio_scraper.catalog.credits import isrc_of, name_key, plain_title
from audio_scraper.catalog.facts import ArtistFacts, SongFacts
from audio_scraper.domain.models import Track
from audio_scraper.http import NAMED_USER_AGENT
from audio_scraper.throttle import Throttle

LOG = logging.getLogger(__name__)

SERVICE = "musicbrainz"
API = "https://musicbrainz.org/ws/2"
MAX_AREA_DEPTH = 6
MAX_ATTEMPTS = 6
SEARCH_LIMIT = 25
# How far MusicBrainz must rank one artist above another of the same name to take it.
CLEAR_LEAD = 10
MAX_PAUSE_S = 60.0
# MusicBrainz files some artists under Europe or the whole world, which no state is.
_NOT_STATES = GONE_STATES | {"XE", "XW"}

type Record = dict[str, JsonValue]


class _Parsed(BaseModel):
    model_config = ConfigDict(extra="ignore", populate_by_name=True)


class CreditedArtist(_Parsed):
    id: str
    name: str


class Credit(_Parsed):
    artist: CreditedArtist
    name: str
    joinphrase: str = ""


class Recording(_Parsed):
    id: str
    title: str = ""
    first_release_date: str | None = Field(None, alias="first-release-date")
    credits: list[Credit] = Field(default_factory=list, alias="artist-credit")

    def is_song(self, track: Track) -> bool:
        """The same title, versions aside, by an artist credited under our artist's name, or
        all of them together under it: never a cover, nor another artist's song."""
        if not self.title or plain_title(self.title) != plain_title(track.title):
            return False
        ours = name_key(track.artist)
        together = "".join(f"{credit.name}{credit.joinphrase}" for credit in self.credits)
        return ours in {name_key(credit.name) for credit in self.credits} | {name_key(together)}


class AreaRef(_Parsed):
    id: str


class Url(_Parsed):
    resource: str


class UrlLink(_Parsed):
    type: str
    url: Url | None = None


class LifeSpan(_Parsed):
    begin: str | None = None


class Artist(_Parsed):
    id: str
    type: str | None = None
    country: str | None = None
    life_span: LifeSpan | None = Field(None, alias="life-span")
    area: AreaRef | None = None
    begin_area: AreaRef | None = Field(None, alias="begin-area")
    links: list[UrlLink] = Field(default_factory=list, alias="relations")

    @property
    def wikidata(self) -> str | None:
        """The artist's Wikidata item, e.g. "Q1146"."""
        return next(
            (
                link.url.resource.rstrip("/").rsplit("/", 1)[-1]
                for link in self.links
                if link.type == "wikidata" and link.url
            ),
            None,
        )


class FoundArtist(_Parsed):
    id: str
    name: str
    score: int = 0


class AreaLink(_Parsed):
    type: str
    direction: str
    ended: bool = False
    area: AreaRef | None = None


class Area(_Parsed):
    id: str
    type: str | None = None
    codes: list[str] = Field(default_factory=list, alias="iso-3166-1-codes")
    relations: list[AreaLink] = Field(default_factory=list)

    @property
    def parent(self) -> str | None:
        """The area containing this one today, else one that once did: a town can keep an
        ended "part of" link to a state it no longer lies in."""
        # "part of", read backwards, points from this area to the one containing it.
        containing = [
            link
            for link in self.relations
            if link.type == "part of" and link.direction == "backward" and link.area
        ]
        current = [link for link in containing if not link.ended]
        link = next(iter(current or containing), None)
        return link.area.id if link and link.area else None


@dataclass(frozen=True)
class MusicBrainzData:
    """What MusicBrainz said about our songs, artists and their areas, kept as it came, so
    new uses can be worked out later without asking again. A missing answer is None, or an
    empty list for an ISRC, so it is asked about once."""

    recordings: dict[str, list[Record]] = field(default_factory=dict)
    artists: dict[str, Record | None] = field(default_factory=dict)
    areas: dict[str, Record | None] = field(default_factory=dict)
    # Found by artist and title, for songs whose ISRC MusicBrainz doesn't know.
    searches: dict[str, list[Record]] = field(default_factory=dict)
    # Found by name, for artists no song ties to theirs, by folded name.
    artist_searches: dict[str, list[Record]] = field(default_factory=dict)

    def artist_named(self, name: str) -> str | None:
        """The artist with exactly this name, when MusicBrainz ranks one clearly above any
        other of that name: "Bob Marley" the reggae artist over the comedian, but neither
        of two producers called "Pips"."""
        key = name_key(name)
        found = [FoundArtist.model_validate(raw) for raw in self.artist_searches.get(key, [])]
        exact = sorted(
            (artist for artist in found if name_key(artist.name) == key),
            key=lambda artist: -artist.score,
        )
        if not exact or (len(exact) > 1 and exact[0].score - exact[1].score < CLEAR_LEAD):
            return None
        return exact[0].id

    def artist_facts(self, name: str) -> ArtistFacts | None:
        mbid = self.artist_named(name)
        return self._facts_of(mbid, name) if mbid else None

    def recording(self, track: Track) -> Recording | None:
        """The earliest released recording the track's ISRC was given to, else the earliest
        found under its artist and title."""
        isrc = isrc_of(track)
        if isrc and (by_isrc := self.recordings.get(isrc)):
            return _earliest(Recording.model_validate(raw) for raw in by_isrc)
        found = (Recording.model_validate(raw) for raw in self.searches.get(search_key(track), []))
        return _earliest(recording for recording in found if recording.is_song(track))

    def needs_search(self, track: Track) -> bool:
        """MusicBrainz doesn't know the ISRC, or there is none, and it wasn't searched yet."""
        isrc = isrc_of(track)
        known = isrc is not None and (isrc not in self.recordings or bool(self.recordings[isrc]))
        return not known and search_key(track) not in self.searches

    def artist(self, mbid: str) -> Artist | None:
        raw = self.artists.get(mbid)
        return Artist.model_validate(raw) if raw else None

    def song_facts(self, track: Track) -> SongFacts | None:
        recording = self.recording(track)
        if recording is None:
            return None
        return SongFacts(
            ids={SERVICE: recording.id},
            first_released=recording.first_release_date,
            artists=tuple(self._artist_facts(credit) for credit in recording.credits),
        )

    def _artist_facts(self, credit: Credit) -> ArtistFacts:
        return self._facts_of(credit.artist.id, credit.name)

    def _facts_of(self, mbid: str, name: str) -> ArtistFacts:
        artist = self.artist(mbid)
        wikidata = artist.wikidata if artist else None
        ids = {SERVICE: mbid} | ({"wikidata": wikidata} if wikidata else {})
        # A person's begin date is their birth, not when they started making music.
        began = (
            artist.life_span.begin
            if artist and artist.life_span and artist.type != "Person"
            else None
        )
        return ArtistFacts(name=name, ids=ids, country=self.state(mbid), began=began)

    def area(self, area_id: str) -> Area | None:
        raw = self.areas.get(area_id)
        return Area.model_validate(raw) if raw else None

    def state(self, mbid: str) -> str | None:
        """The artist's state today, e.g. "RS" for a band MusicBrainz files under Yugoslavia
        but which started in Belgrade."""
        artist = self.artist(mbid)
        if artist is None:
            return None
        if artist.country and artist.country not in _NOT_STATES:
            return artist.country
        for start in (artist.begin_area, artist.area):
            if start and (state := self._country_of(start.id)):
                return state
        return None

    def areas_to_ask(self, mbid: str) -> list[str]:
        """The next area to look up on the way to the artist's state today, if any."""
        artist = self.artist(mbid)
        if artist is None or (artist.country and artist.country not in _NOT_STATES):
            return []
        missing: list[str] = []
        for start in (artist.begin_area, artist.area):
            area_id = start.id if start else None
            for _ in range(MAX_AREA_DEPTH):
                if area_id is None:
                    break
                if area_id not in self.areas:
                    missing.append(area_id)
                    break
                area = self.area(area_id)
                area_id = area.parent if area and not _is_state(area) else None
        return missing

    def _country_of(self, area_id: str) -> str | None:
        current: str | None = area_id
        for _ in range(MAX_AREA_DEPTH):
            area = self.area(current) if current else None
            if area is None:
                return None
            if _is_state(area):
                return area.codes[0]
            current = area.parent
        return None


def _records(answer: Record | None, key: str) -> list[Record]:
    found = answer.get(key) if answer else None
    return [raw for raw in found if isinstance(raw, dict)] if isinstance(found, list) else []


def search_key(track: Track) -> str:
    return f"{name_key(track.artist)}|{plain_title(track.title)}"


def _earliest(recordings: Iterable[Recording]) -> Recording | None:
    return min(recordings, key=lambda one: one.first_release_date or "9999", default=None)


def _phrase(text: str) -> str:
    """Quoted for MusicBrainz's search, which reads Lucene's query syntax."""
    return '"' + text.replace("\\", "\\\\").replace('"', '\\"') + '"'


def _is_state(area: Area) -> bool:
    return area.type == "Country" and bool(area.codes) and area.codes[0] not in _NOT_STATES


class MusicBrainzLookups(Protocol):
    async def recordings(self, isrc: str) -> list[Record]: ...
    async def artist(self, mbid: str) -> Record | None: ...
    async def area(self, area_id: str) -> Record | None: ...
    async def search(self, track: Track) -> list[Record]: ...
    async def find_artist(self, name: str) -> list[Record]: ...


class MusicBrainz:
    """MusicBrainz's free web service, at the one request a second it allows."""

    def __init__(
        self, http: httpx.AsyncClient, throttle: Throttle, first_pause_s: float = 1.0
    ) -> None:
        self._http = http
        self._throttle = throttle
        self._first_pause_s = first_pause_s

    async def recordings(self, isrc: str) -> list[Record]:
        return _records(await self._get(f"isrc/{isrc}", inc="artist-credits"), "recordings")

    async def artist(self, mbid: str) -> Record | None:
        return await self._get(f"artist/{mbid}", inc="url-rels")

    async def area(self, area_id: str) -> Record | None:
        return await self._get(f"area/{area_id}", inc="area-rels")

    async def search(self, track: Track) -> list[Record]:
        query = f"recording:{_phrase(track.title)} AND artist:{_phrase(track.artist)}"
        answer = await self._get("recording", query=query)
        return _records(answer, "recordings")

    async def find_artist(self, name: str) -> list[Record]:
        return _records(await self._get("artist", query=f"artist:{_phrase(name)}"), "artists")

    async def _get(
        self, path: str, inc: str | None = None, query: str | None = None
    ) -> Record | None:
        """None when MusicBrainz doesn't know it. MusicBrainz also answers 503 when the whole
        service is busy, whatever our pace, so a refused request waits longer each time and
        is asked again, while the pace stays the same."""
        params = {
            "fmt": "json",
            **({"inc": inc} if inc else {}),
            **({"query": query, "limit": str(SEARCH_LIMIT)} if query else {}),
        }
        for attempt in range(MAX_ATTEMPTS):
            await self._throttle.wait()
            response = await self._http.get(
                f"{API}/{path}", params=params, headers={"User-Agent": NAMED_USER_AGENT}
            )
            if response.status_code != httpx.codes.SERVICE_UNAVAILABLE:
                break
            if attempt < MAX_ATTEMPTS - 1:
                pause = _retry_after(response) or self._first_pause_s * 2**attempt
                LOG.info("musicbrainz_busy", extra={"path": path, "pause_s": pause})
                await asyncio.sleep(pause)
        if response.status_code == httpx.codes.NOT_FOUND:
            return None
        response.raise_for_status()
        answer = response.json()
        return answer if isinstance(answer, dict) else None


def _retry_after(response: httpx.Response) -> float | None:
    """The wait MusicBrainz asks for, in seconds, when it says."""
    try:
        return min(float(response.headers.get("Retry-After", "")), MAX_PAUSE_S)
    except ValueError:
        return None
