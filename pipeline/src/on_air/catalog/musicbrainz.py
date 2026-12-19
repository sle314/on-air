from collections import defaultdict
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from functools import cached_property
from typing import Protocol

from pydantic import Field

from on_air.answers import Lenient, Record
from on_air.catalog.countries import FORMER_STATES, GONE_STATES, release_day
from on_air.catalog.credits import isrc_of, names_a_version, plain_title
from on_air.catalog.facts import ArtistFacts, SongFacts
from on_air.domain.models import Track
from on_air.domain.text import artist_match_key, fold, name_key, words

SERVICE = "musicbrainz"
MAX_AREA_DEPTH = 6
# How far MusicBrainz must rank one artist above another of the same name to take it.
CLEAR_LEAD = 10
# MusicBrainz files some artists under Europe or the whole world, which no state is.
_NOT_STATES = GONE_STATES | {"XE", "XW"}
# Gone states but the ones a song's countries name.
_NOT_RELEASE_STATES = _NOT_STATES - FORMER_STATES.keys()
# How many recordings a search asks for, kept on each one it finds: a saved answer filling
# the 25 searches once asked for may have missed the song's first recording.
SEARCH_LIMIT = 100
SEARCHED_FOR = "searched-for"
_EARLIER_SEARCH_LIMIT = 25
# Words in a recording's disambiguation or title that make it another take of the song than
# the one first released, unless our own title says it is one: "live, 1974-06-16: Toronto".
_OTHER_TAKES = frozenset(
    ["live", "uzivo", "dj", "video", "demo", "instrumental", "karaoke", "remix"]
)
# A scan's year before this is a placeholder, not a release.
_FIRST_RECORD_YEAR = 1900


class CreditedArtist(Lenient):
    id: str
    name: str


class ArtistCredit(Lenient):
    artist: CreditedArtist
    name: str
    joinphrase: str = ""


class EventArea(Lenient):
    codes: list[str] = Field(default_factory=list, alias="iso-3166-1-codes")


class ReleaseEvent(Lenient):
    when: str | None = Field(None, alias="date")
    area: EventArea | None = None


class Release(Lenient):
    when: str | None = Field(None, alias="date")
    country: str | None = None
    events: list[ReleaseEvent] = Field(default_factory=list, alias="release-events")

    def where_and_when(self) -> list[tuple[str, str | None]]:
        """Each dated time and place it came out, the release's own when it lists none, dated
        as MusicBrainz dates it: "1985", "1985-05" or "1985-05-12"."""
        found = [
            (event.when, event.area.codes[0] if event.area and event.area.codes else None)
            for event in self.events
        ] or [(self.when, self.country)]
        return [(when, place) for when, place in found if when and release_day(when)]


class Recording(Lenient):
    id: str
    title: str = ""
    first_release_date: str | None = Field(None, alias="first-release-date")
    disambiguation: str = ""
    credits: list[ArtistCredit] = Field(default_factory=list, alias="artist-credit")
    releases: list[Release] = Field(default_factory=list)

    @property
    def first_released_in(self) -> str | None:
        """The state its first release came out in, Yugoslavia and Czechoslovakia included.
        None when unsure: releases that day came out in several places, or worldwide, or
        the releases listed miss the first one."""
        first = self.first_release_date
        events = [event for release in self.releases for event in release.where_and_when()]
        if not first or release_day(first) is None or not events:
            return None
        # Compared at the first release's precision: a release dated by its year alone can't
        # be placed before or after one dated to the day in that year.
        if any(len(when) < len(first) and first.startswith(when) for when, _ in events):
            return None
        if min(when[: len(first)] for when, _ in events) != first:
            return None
        places = {place for when, place in events if when[: len(first)] == first}
        place = places.pop() if len(places) == 1 else None
        return place if place and place not in _NOT_RELEASE_STATES else None

    def is_song(self, track: Track) -> bool:
        """The same title, versions aside, by an artist credited under our artist's name, or
        all of them together under it: never a cover, nor another artist's song, nor a live
        take, mix or video unless our title names one."""
        if not self.title or plain_title(self.title) != plain_title(track.title):
            return False
        described = words(fold(f"{self.disambiguation} {self.title}")).split()
        other_takes = _OTHER_TAKES & set(described)
        if other_takes - set(words(fold(track.title)).split()):
            return False
        ours = name_key(track.artist)
        together = self.credit_line
        return ours in {name_key(credit.name) for credit in self.credits} | {name_key(together)}

    @property
    def credit_line(self) -> str:
        """All its credits as one name, e.g. "Neil Young & Crazy Horse"."""
        return "".join(f"{credit.name}{credit.joinphrase}" for credit in self.credits)


class AreaRef(Lenient):
    id: str


class Url(Lenient):
    resource: str


class UrlLink(Lenient):
    type: str
    url: Url | None = None


class LifeSpan(Lenient):
    begin: str | None = None


class Artist(Lenient):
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


class FoundArtist(Lenient):
    id: str
    name: str
    score: int = 0


class AreaLink(Lenient):
    type: str
    direction: str
    ended: bool = False
    area: AreaRef | None = None


class Area(Lenient):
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
    # Artists a person picked by hand, by folded name.
    chosen: Mapping[str, str] = field(default_factory=dict)
    # Searches asked by the title without its version parts.
    plain_searches: set[str] = field(default_factory=set)

    def artist_named(self, name: str) -> str | None:
        """The artist with this name, when MusicBrainz ranks one clearly above any other of
        that name: "Bob Marley" the reggae artist over the comedian, but neither of two
        producers called "Pips"."""
        key = artist_match_key(name)
        found = [
            FoundArtist.model_validate(raw) for raw in self.artist_searches.get(name_key(name), [])
        ]
        exact = sorted(
            (artist for artist in found if artist_match_key(artist.name) == key),
            key=lambda artist: -artist.score,
        )
        if not exact or (len(exact) > 1 and exact[0].score - exact[1].score < CLEAR_LEAD):
            return None
        return exact[0].id

    def credited_as(self, name: str) -> set[tuple[str, ...]]:
        """The artists credited under this name on songs found by their ISRC: one artist
        credited by it, or every artist of a credit line that reads as it ("Neil Young &
        Crazy Horse"). More than one entry means the name stands for different artists."""
        return self._credited_by_name.get(artist_match_key(name), set())

    @cached_property
    def _credited_by_name(self) -> dict[str, set[tuple[str, ...]]]:
        # Read once: recordings are all asked before any artist is looked up by name.
        found: defaultdict[str, set[tuple[str, ...]]] = defaultdict(set)
        # Only the recording each ISRC stands for, as songs take it: another one under the same
        # ISRC may credit a namesake, which the search's clear-lead check would have caught.
        for answer in self.recordings.values():
            recording = _earliest(map(Recording.model_validate, answer))
            if recording is None:
                continue
            for credit in recording.credits:
                for named in {credit.name, credit.artist.name}:
                    found[artist_match_key(named)].add((credit.artist.id,))
            if len(recording.credits) > 1:
                every = tuple(credit.artist.id for credit in recording.credits)
                found[artist_match_key(recording.credit_line)].add(every)
        return found

    def needs_name_search(self, name: str) -> bool:
        key = name_key(name)
        return not (key in self.chosen or self.credited_as(name) or key in self.artist_searches)

    def artist_ids(self, name: str) -> tuple[str, ...]:
        """The MusicBrainz artists a name of ours stands for: as picked by hand, else as
        credited on our songs, else as a search by it surely found; empty when unsure."""
        if chosen := self.chosen.get(name_key(name)):
            return (chosen,)
        credited = self.credited_as(name)
        if credited:
            return next(iter(credited)) if len(credited) == 1 else ()
        mbid = self.artist_named(name)
        return (mbid,) if mbid else ()

    def artist_facts(self, name: str) -> ArtistFacts | None:
        """A credit line of several artists counts as one artist only for a state they all
        share: it has no MusicBrainz id of its own."""
        match self.artist_ids(name):
            case ():
                return None
            case (mbid,):
                return self._facts_of(mbid, name)
            case several:
                states = {self.state(mbid) for mbid in several}
                shared = next(iter(states)) if len(states) == 1 else None
                return ArtistFacts(name=name, country=shared)

    def recording(self, track: Track) -> Recording | None:
        """The earliest released recording the track's ISRC was given to, else the earliest
        found under its artist and title."""
        return _earliest(self._candidates(track))

    def _candidates(self, track: Track) -> list[Recording]:
        isrc = isrc_of(track)
        if isrc and (by_isrc := self.recordings.get(isrc)):
            return [Recording.model_validate(raw) for raw in by_isrc]
        found = (Recording.model_validate(raw) for raw in self.searches.get(search_key(track), []))
        return [recording for recording in found if recording.is_song(track)]

    def needs_isrc_lookup(self, isrc: str) -> bool:
        """Not asked yet, or asked before recordings were asked for their releases too."""
        if isrc not in self.recordings:
            return True
        return any("releases" not in raw for raw in self.recordings[isrc])

    def needs_search(self, track: Track) -> bool:
        """MusicBrainz doesn't know the ISRC, or there is none, and it wasn't searched yet, or
        only for fewer recordings than it found, or by a title still naming its version."""
        isrc = isrc_of(track)
        known = isrc is not None and (isrc not in self.recordings or bool(self.recordings[isrc]))
        if known:
            return False
        key = search_key(track)
        found = self.searches.get(key)
        return (
            found is None
            or (
                len(found) >= _EARLIER_SEARCH_LIMIT
                and not any(SEARCHED_FOR in raw for raw in found)
            )
            or (names_a_version(track.title) and key not in self.plain_searches)
        )

    def artist(self, mbid: str) -> Artist | None:
        raw = self.artists.get(mbid)
        return Artist.model_validate(raw) if raw else None

    def song_facts(self, track: Track) -> SongFacts | None:
        candidates = self._candidates(track)
        recording = _earliest(candidates)
        if recording is None:
            return None
        # The recording on the most releases names the song, but the song came out on the
        # earliest day of that year any of them did: a single months before the album may
        # still have come out in a state that ended in between.
        out = _first_dated(candidates, recording)
        first, where = out.first_release_date, out.first_released_in
        # The recording found is often a reissue's or a compilation's, with a first release
        # of its own: a year on the scan before it, or one where it has none, means an
        # earlier one, placed nowhere.
        if _scan_comes_first(track.released, first):
            first, where = track.released, None
        return SongFacts(
            ids={SERVICE: recording.id},
            first_released=first,
            first_released_in=where,
            artists=tuple(
                self._facts_of(credit.artist.id, credit.name) for credit in recording.credits
            ),
        )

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


def search_key(track: Track) -> str:
    return f"{name_key(track.artist)}|{plain_title(track.title)}"


def _earliest(recordings: Iterable[Recording]) -> Recording | None:
    """The first released, by year: within one, the one on the most releases, as a song's
    best known recording is, over one dated by its year alone that came out once."""
    return min(recordings, key=_first_out, default=None)


def _first_out(recording: Recording) -> tuple[str, int, str]:
    when = recording.first_release_date or "9999"
    return when[:4], -len(recording.releases), when


def _first_dated(candidates: Iterable[Recording], chosen: Recording) -> Recording:
    """The one of the chosen recording's year that came out first, a full date before a year
    alone."""
    year = (chosen.first_release_date or "")[:4]
    same_year = [c for c in candidates if year and (c.first_release_date or "")[:4] == year]
    return min(same_year, key=_dated, default=chosen)


def _dated(recording: Recording) -> str:
    # "~" sorts after digits, so "1991" alone comes after any day in 1991.
    return (recording.first_release_date or "").ljust(len("1991-01-01"), "~")


def _scan_comes_first(year: str | None, first: str | None) -> bool:
    scanned, out = release_day(year), release_day(first)
    if scanned is None or not _FIRST_RECORD_YEAR <= scanned.year <= datetime.now(UTC).year:
        return False
    return out is None or scanned.year < out.year


def _is_state(area: Area) -> bool:
    return area.type == "Country" and bool(area.codes) and area.codes[0] not in _NOT_STATES


class MusicBrainzLookups(Protocol):
    async def recordings(self, isrc: str) -> list[Record]: ...
    async def artist(self, mbid: str) -> Record | None: ...
    async def area(self, area_id: str) -> Record | None: ...
    async def search(self, track: Track) -> list[Record]: ...
    async def find_artist(self, name: str) -> list[Record]: ...
