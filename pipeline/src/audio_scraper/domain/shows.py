import calendar
import tomllib
from pathlib import Path

from pydantic import field_validator

from audio_scraper.domain.dates import resolve_air_date
from audio_scraper.domain.models import Episode, Model
from audio_scraper.domain.text import fold


class TitleRule(Model):
    all_of: tuple[str, ...] = ()
    any_of: tuple[str, ...] = ()

    def matches(self, title: str) -> bool:
        text = fold(title)
        has_all = all(fold(word) in text for word in self.all_of)
        return has_all and (not self.any_of or any(fold(word) in text for word in self.any_of))


class Show(Model):
    slug: str
    name: str
    source: str
    account: str
    weekday: calendar.Day | None = None
    titles: TitleRule = TitleRule()
    description: str | None = None
    image_url: str | None = None

    @field_validator("weekday", mode="before")
    @classmethod
    def _parse_weekday(cls, value: object) -> object:
        if not isinstance(value, str):
            return value
        try:
            return calendar.Day[value.upper()]
        except KeyError:
            msg = f"unknown weekday {value!r}"
            raise ValueError(msg) from None

    @classmethod
    def load(cls, path: Path) -> Show:
        return cls.model_validate(tomllib.loads(path.read_text()))

    def includes(self, episode: Episode) -> bool:
        return self.titles.matches(episode.title)

    def with_air_date(self, episode: Episode) -> Episode:
        aired_on = resolve_air_date(episode.title, episode.published_at.date(), self.weekday)
        return episode.model_copy(update={"aired_on": aired_on})
