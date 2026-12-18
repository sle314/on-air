import pytest

from audio_scraper.db.slugs import slug_of, unique_slugs


@pytest.mark.parametrize(
    ("folded", "slug"),
    [
        ("nick cave the bad seeds", "nick-cave-the-bad-seeds"),
        ("khruangbin|texas sun", "khruangbin-texas-sun"),
        ("|me and giuliani", "me-and-giuliani"),
        ("цеца", "цеца"),
        ("", "artist"),
    ],
)
def test_a_folded_name_becomes_an_address_part(folded: str, slug: str) -> None:
    assert slug_of(folded, "artist") == slug


def test_names_taken_get_the_next_free_number() -> None:
    names = ["azra", "foo", "foo", "foo 2", "", "", "foo"]
    assert unique_slugs([(name, None) for name in names], "artist") == [
        "azra",
        "foo",
        "foo-3",
        "foo-2",
        "artist",
        "artist-2",
        "foo-4",
    ]


def test_names_with_a_slug_keep_it_and_newcomers_take_what_is_free() -> None:
    named = [("foo", None), ("foo", "foo"), ("bar", "foo-2"), ("foo", None), ("baz", "baz")]
    assert unique_slugs(named, "artist") == ["foo-3", "foo", "foo-2", "foo-4", "baz"]


def test_newcomers_never_take_a_retired_slug() -> None:
    named = [("foo", "foo"), ("foo", None), ("foo 2", None)]
    assert unique_slugs(named, "artist", {"foo-2"}) == ["foo", "foo-3", "foo-2-2"]
