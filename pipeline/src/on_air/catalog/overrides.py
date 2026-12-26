import tomllib
from collections.abc import Mapping
from pathlib import Path
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints

from on_air.catalog.countries import GONE_STATES
from on_air.domain.text import name_key

MusicBrainzId = Annotated[
    str,
    StringConstraints(pattern=r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"),
]
# Codes that look like a state's but name none today: the file sets where an artist is now.
_NOT_TODAYS_STATES = GONE_STATES | {"UK", "EU", "XE", "XW"}


def _todays_state(code: str) -> str:
    if code in _NOT_TODAYS_STATES:
        msg = f"{code} is not a state today; give one such as GB, RS or HR"
        raise ValueError(msg)
    return code


CountryCode = Annotated[
    str, StringConstraints(pattern=r"^[A-Z]{2}$"), AfterValidator(_todays_state)
]


class _OverridesFile(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    musicbrainz: dict[str, MusicBrainzId] = Field(default_factory=dict)
    country: dict[str, CountryCode] = Field(default_factory=dict)
    same: dict[str, str] = Field(default_factory=dict)


class ArtistOverrides(BaseModel):
    """What a person decided about artists matching gets wrong or can't place, by folded
    name: their MusicBrainz artist, their country outright, or the one artist several names
    the store keeps apart mean."""

    model_config = ConfigDict(frozen=True)

    musicbrainz: Mapping[str, str] = Field(default_factory=dict)
    countries: Mapping[str, str] = Field(default_factory=dict)
    same: Mapping[str, str] = Field(default_factory=dict)

    @classmethod
    def load(cls, path: Path) -> ArtistOverrides:
        """None set when the file isn't there."""
        if not path.exists():
            return cls()
        written = _OverridesFile.model_validate(tomllib.loads(path.read_text()))
        return cls(
            musicbrainz=_by_key(written.musicbrainz),
            countries=_by_key(written.country),
            same=_by_key(written.same),
        )


def _by_key[T](by_name: Mapping[str, T]) -> dict[str, T]:
    return {name_key(name): value for name, value in by_name.items() if name_key(name)}
