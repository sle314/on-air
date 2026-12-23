import tomllib
from pathlib import Path

from pydantic import Field

from on_air.domain.models import Model


class Band(Model):
    """A band whose concerts are loaded, chosen by hand in bands/<slug>.toml."""

    slug: str
    # setlist.fm knows artists by their MusicBrainz id, so this picks the band, not a name.
    mbid: str
    # Song titles as setlist.fm's users wrote them, mapped to the title they should read.
    titles: dict[str, str] = Field(default_factory=dict)
    # False for a band whose concerts are only written by hand: the sync leaves it out.
    sync: bool = True

    @classmethod
    def load(cls, path: Path) -> Band:
        return cls.model_validate(tomllib.loads(path.read_text()))
