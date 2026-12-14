import pytest

from audio_scraper.evaluation.compare import evaluate
from tests.factories import play, reference


def test_pairs_reference_with_plays_despite_spelling() -> None:
    result = evaluate(
        [
            reference("Toots & The Maytals", "Pressure Drop", 60),
            reference("Meute", "You & Me", 300),
        ],
        [
            play("1", 75, "Toots and the Maytals", "Pressure Drop (Remastered)"),
            play("2", 290, "MEUTE", "You & Me"),
            play("3", 900, "Someone", "Unlisted"),
        ],
    )
    assert [pair.play.track.key for pair in result.pairs] == ["1", "2"]
    assert result.recall == 1.0
    assert result.precision == 2 / 3
    assert result.median_start_error_s == 12.5
    assert [p.track.key for p in result.extra] == ["3"]


def test_same_artist_different_song_is_missed() -> None:
    result = evaluate(
        [reference("The Who", "Baba O'Riley")], [play("1", 0, "The Who", "My Generation")]
    )
    assert result.pairs == ()
    assert result.recall == 0.0
    assert len(result.missed) == 1


def test_each_play_pairs_at_most_once() -> None:
    result = evaluate([reference("A", "Song"), reference("A", "Song")], [play("1", 0, "A", "Song")])
    assert len(result.pairs) == 1
    assert len(result.missed) == 1


def test_empty_inputs_have_zero_scores() -> None:
    result = evaluate([], [])
    assert (result.recall, result.precision, result.median_start_error_s) == (0.0, 0.0, None)


def test_word_subsets_do_not_pair() -> None:
    result = evaluate([reference("Beatles", "Love")], [play("1", 0, "The Beatles", "Love Me Do")])
    assert result.pairs == ()


def test_names_that_normalize_to_nothing_still_pair() -> None:
    result = evaluate(
        [reference("X", "Feat of Clay"), reference("Y", "[Untitled]")],
        [play("1", 0, "X", "Feat. of Clay"), play("2", 0, "Y", "(Untitled)")],
    )
    assert len(result.pairs) == 2


@pytest.mark.parametrize(
    ("expected", "found"),
    [
        (("Beatles", "Help"), ("The Beatles", "Help!")),
        (("Massive Attack", "Teardrop"), ("Massive Attack & Tracey Thorn", "Teardrop")),
        (("Artist", "Song"), ("Artist", "Song - 2011 Remaster")),
    ],
)
def test_common_spelling_differences_pair(
    expected: tuple[str, str], found: tuple[str, str]
) -> None:
    assert len(evaluate([reference(*expected)], [play("1", 0, *found)]).pairs) == 1
