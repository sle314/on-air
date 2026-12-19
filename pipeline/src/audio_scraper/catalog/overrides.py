import tomllib
from collections.abc import Mapping
from pathlib import Path
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from audio_scraper.domain.text import name_key

MusicBrainzId = Annotated[
    str,
    StringConstraints(pattern=r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"),
]
CountryCode = Annotated[str, StringConstraints(pattern=r"^[A-Z]{2}$")]


class _OverridesFile(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    musicbrainz: dict[str, MusicBrainzId] = Field(default_factory=dict)
    country: dict[str, CountryCode] = Field(default_factory=dict)


class ArtistOverrides(BaseModel):
    """What a person decided about artists matching gets wrong or can't place, by folded
    name: their MusicBrainz artist, or their country outright."""

    model_config = ConfigDict(frozen=True)

    musicbrainz: Mapping[str, str] = Field(default_factory=dict)
    countries: Mapping[str, str] = Field(default_factory=dict)

    @classmethod
    def load(cls, path: Path) -> ArtistOverrides:
        """None set when the file isn't there."""
        if not path.exists():
            return cls()
        written = _OverridesFile.model_validate(tomllib.loads(path.read_text()))
        return cls(musicbrainz=_by_key(written.musicbrainz), countries=_by_key(written.country))


def _by_key[T](by_name: Mapping[str, T]) -> dict[str, T]:
    return {name_key(name): value for name, value in by_name.items() if name_key(name)}
