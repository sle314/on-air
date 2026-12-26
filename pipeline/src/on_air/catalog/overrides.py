import tomllib
from collections.abc import Mapping
from dataclasses import replace
from pathlib import Path
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints

from on_air.catalog.countries import GONE_STATES
from on_air.catalog.store import Catalog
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
    # One state, or several for a band whose members come from more than one.
    country: dict[str, CountryCode | Annotated[list[CountryCode], Field(min_length=1)]] = Field(
        default_factory=dict
    )
    same: dict[str, str] = Field(default_factory=dict)
    not_an_artist: dict[str, str] = Field(default_factory=dict)


class ArtistOverrides(BaseModel):
    """What a person decided about artists matching gets wrong or can't place, by folded
    name: their MusicBrainz artist, their country outright, the one artist several names
    the store keeps apart mean, or that a name credited beside artists is none."""

    model_config = ConfigDict(frozen=True)

    musicbrainz: Mapping[str, str] = Field(default_factory=dict)
    countries: Mapping[str, str] = Field(default_factory=dict)
    # The states after the first of an artist that belongs to several.
    also_in: Mapping[str, tuple[str, ...]] = Field(default_factory=dict)
    same: Mapping[str, str] = Field(default_factory=dict)
    # Names credited beside artists that are none, such as a label.
    not_artists: frozenset[str] = frozenset()

    def applied_to(self, catalog: Catalog) -> Catalog:
        """The catalog crediting songs as decided here."""
        return replace(catalog, same=self.same, not_artists=self.not_artists)

    @classmethod
    def load(cls, path: Path) -> ArtistOverrides:
        """None set when the file isn't there."""
        if not path.exists():
            return cls()
        written = _OverridesFile.model_validate(tomllib.loads(path.read_text()))
        by_key = _by_key(written.country)
        return cls(
            musicbrainz=_by_key(written.musicbrainz),
            countries={name: _states(given)[0] for name, given in by_key.items()},
            also_in={
                name: _states(given)[1:] for name, given in by_key.items() if _states(given)[1:]
            },
            same=_by_key(written.same),
            not_artists=frozenset(written.not_an_artist),
        )


def _states(given: str | list[str]) -> tuple[str, ...]:
    return (given,) if isinstance(given, str) else tuple(given)


def _by_key[T](by_name: Mapping[str, T]) -> dict[str, T]:
    return {name_key(name): value for name, value in by_name.items() if name_key(name)}
