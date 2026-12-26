from pathlib import Path

from on_air.catalog.store import Catalog, read_catalog
from on_air.storage import ARTIST_NAMES, TRACK_DETAILS, JsonStore
from tests.factories import track


def test_fetched_details_fill_only_what_a_track_lacks() -> None:
    saved = track("a").model_copy(update={"album": "Saved"})
    fresh = track("a", "Other").model_copy(update={"album": "Fresh", "genre": "Rock"})
    filled = Catalog(details={"a": fresh}).track(saved)
    assert (filled.artist, filled.album, filled.genre) == ("Artist", "Saved", "Rock")
    assert Catalog().track(saved) is saved


def test_credits_use_the_fetched_artist_name() -> None:
    named = track("a", "Mac Miller & Empire Of The Sun").model_copy(update={"apple_artist_id": "7"})
    found = Catalog(artist_names={"7": "Mac Miller"}).credits(named)
    assert [c.name for c in found] == ["Mac Miller", "Empire Of The Sun"]


def test_a_damaged_file_leaves_the_other_one_readable(tmp_path: Path) -> None:
    store = JsonStore(tmp_path)
    names: dict[str, str | None] = {"7": "Mac Miller"}
    store.write(ARTIST_NAMES, names)
    (tmp_path / TRACK_DETAILS.filename).write_text("{")
    assert read_catalog(store) == Catalog(artist_names=names)


def test_a_name_that_is_no_artist_is_left_out_unless_it_is_all_there_is() -> None:
    catalog = Catalog(
        artist_names={"7": "The Dip", "8": "War Child Records"},
        not_artists=frozenset({"OurVinyl Blues & Soul", "War Child Records"}),
    )

    def names(credit: str, apple: str) -> list[str]:
        played = track("a", credit).model_copy(update={"apple_artist_id": apple})
        return [c.name for c in catalog.credits(played)]

    assert names("The Dip & OurVinyl Blues & Soul", "7") == ["The Dip"]
    assert names("War Child Records", "8") == ["War Child Records"]
