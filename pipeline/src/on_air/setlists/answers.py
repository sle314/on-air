import re
from datetime import date

from pydantic import Field, field_validator

from on_air.answers import Lenient, Record

_DAY_MONTH_YEAR = re.compile(r"(\d{2})-(\d{2})-(\d{4})")


class Named(Lenient):
    mbid: str | None = None
    name: str


class Country(Lenient):
    code: str
    name: str


class City(Lenient):
    id: str | None = None
    name: str
    state: str | None = None
    country: Country | None = None


class Venue(Lenient):
    id: str | None = None
    name: str = ""
    city: City | None = None


class Tour(Lenient):
    name: str


class Song(Lenient):
    # A song nobody could name is listed with an empty name.
    name: str = ""
    info: str | None = None
    # Played from a recording, such as an intro, not by the band.
    tape: bool = False
    # The artist whose song this is, when the band covered it.
    cover: Named | None = None
    guest: Named | None = Field(default=None, alias="with")


class SetPart(Lenient):
    name: str | None = None
    # Which encore this is, counted from 1; missing for the main set.
    encore: int | None = None
    songs: list[Song] = Field(default_factory=list, alias="song")


class Sets(Lenient):
    parts: list[SetPart] = Field(default_factory=list, alias="set")


class Setlist(Lenient):
    id: str
    # Changes whenever the setlist is edited.
    version_id: str | None = Field(default=None, alias="versionId")
    event_date: date = Field(alias="eventDate")
    artist: Named
    venue: Venue | None = None
    tour: Tour | None = None
    sets: Sets = Field(default_factory=Sets)
    url: str
    info: str | None = None

    @field_validator("event_date", mode="before")
    @classmethod
    def _day_month_year(cls, value: object) -> object:
        if isinstance(value, str) and (parts := _DAY_MONTH_YEAR.fullmatch(value)):
            day, month, year = parts.groups()
            return date(int(year), int(month), int(day))
        return value

    @property
    def songs(self) -> list[Song]:
        return [song for part in self.sets.parts for song in part.songs]


class SetlistPage(Lenient):
    total: int
    page: int
    items_per_page: int = Field(alias="itemsPerPage")
    # Kept as answered, so a later need reads it from the saved file, not a second fetch.
    setlists: list[Record] = Field(default_factory=list, alias="setlist")
