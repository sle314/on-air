from pathlib import Path

import pytest
from pydantic import ValidationError

from audio_scraper.catalog.overrides import ArtistOverrides

AZRA = "0b6b1cb5-3b54-4e1f-9c39-a3c0c6a62d1c"


def test_artists_set_by_hand_are_kept_by_folded_name(tmp_path: Path) -> None:
    path = tmp_path / "artists.toml"
    path.write_text(
        f'[musicbrainz]\n"AZRA" = "{AZRA}"\n\n[country]\n"Orkestar Josipa Cvitanovića" = "HR"\n'
    )
    assert ArtistOverrides.load(path) == ArtistOverrides(
        musicbrainz={"azra": AZRA}, countries={"orkestar josipa cvitanovica": "HR"}
    )


def test_no_file_sets_nothing(tmp_path: Path) -> None:
    assert ArtistOverrides.load(tmp_path / "artists.toml") == ArtistOverrides()


def test_the_checked_in_file_reads() -> None:
    ArtistOverrides.load(Path(__file__).parents[2] / "artists.toml")


@pytest.mark.parametrize(
    "written",
    [
        '[musicbrainz]\nAzra = "azra"\n',
        '[country]\nAzra = "Croatia"\n',
        '[countries]\nAzra = "HR"\n',
        '[country]\nAzra = "YU"\n',
        '[country]\nAzra = "UK"\n',
    ],
    ids=["not-an-id", "not-a-code", "unknown-table", "gone-state", "not-a-state"],
)
def test_a_mistyped_file_is_refused(tmp_path: Path, written: str) -> None:
    path = tmp_path / "artists.toml"
    path.write_text(written)
    with pytest.raises(ValidationError):
        ArtistOverrides.load(path)
