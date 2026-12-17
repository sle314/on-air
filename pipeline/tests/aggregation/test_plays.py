import pytest

from audio_scraper.aggregation.plays import aggregate
from audio_scraper.domain.models import ClipStatus
from audio_scraper.params import AggregationParams
from tests.factories import CLIP_S, STEP_S, clips

PARAMS = AggregationParams(min_hits=2, max_gap=1)


def plays(*sequence: str | None, params: AggregationParams = PARAMS) -> list[tuple[str, int]]:
    return [(play.track.key, play.hits) for play in aggregate(clips(*sequence), params)]


def test_consecutive_matches_become_one_play() -> None:
    found = aggregate(clips("a", "a", "a", "b", "b"), PARAMS)
    assert [(p.track.key, p.start_s, p.end_s, p.hits) for p in found] == [
        ("a", 0.0, 2 * STEP_S + CLIP_S, 3),
        ("b", 3 * STEP_S, 4 * STEP_S + CLIP_S, 2),
    ]


def test_tolerates_short_gaps_without_match() -> None:
    assert plays("a", None, "a", None, None, "b", "b") == [("a", 2), ("b", 2)]


def test_long_gap_splits_a_play() -> None:
    assert plays("a", "a", None, None, None, "a", "a") == [("a", 2), ("a", 2)]


def test_single_hits_are_dropped() -> None:
    assert plays("a", "a", "x", "b", "b") == [("a", 2), ("b", 2)]


def test_play_interrupted_by_a_false_match_is_joined() -> None:
    assert plays("a", "a", "x", "a", "a") == [("a", 4)]


def test_false_matches_early_in_a_song_keep_its_start() -> None:
    found = aggregate(clips("a", "x", "a", "y", "a", "a", "a", "a"), PARAMS)
    assert [(p.track.key, p.start_s, p.hits) for p in found] == [("a", 0.0, 6)]


def test_recurring_false_match_does_not_split_a_play() -> None:
    wide = AggregationParams(min_hits=2, max_gap=3)
    sequence = ("a", "a", "x", "a", "a", "a", "x", "a")
    assert plays(*sequence, params=wide) == [("a", 6)]


def test_alternating_matches_keep_both_tracks_as_overlapping_plays() -> None:
    wide = AggregationParams(min_hits=2, max_gap=3)
    assert plays("a", "b", "a", "b", "a", "b", params=wide) == [("a", 3), ("b", 3)]


def test_next_song_starts_where_its_first_match_is() -> None:
    found = aggregate(clips("a", "a", "a", "b", "a", "b", "b", "b"), AggregationParams())
    assert [(p.track.key, p.start_s, p.hits) for p in found] == [("a", 0, 4), ("b", 3 * STEP_S, 4)]


def test_sparse_recurring_match_is_not_a_play() -> None:
    wide = AggregationParams(min_hits=2, max_gap=3)
    assert plays("x", None, None, None, "x", params=wide) == []


def test_short_confirmed_track_between_plays_is_kept() -> None:
    assert plays("a", "a", "b", "b", "a", "a") == [("a", 2), ("b", 2), ("a", 2)]


def test_min_hits_of_one_keeps_single_matches() -> None:
    singles = AggregationParams(min_hits=1, max_gap=1)
    assert plays("a", None, None, "b", params=singles) == [("a", 1), ("b", 1)]


def test_no_matches_gives_no_plays() -> None:
    assert plays(None, None) == []


def test_talked_over_song_matched_every_third_clip_is_kept() -> None:
    sparse = ("a", None, None, "a", None, None, "a", None, None, "a")
    assert plays(*sparse, params=AggregationParams()) == [("a", 4)]


def test_track_played_in_between_splits_a_play_with_default_params() -> None:
    found = plays("a", "a", "b", "b", "a", "a", params=AggregationParams())
    assert found == [("a", 2), ("b", 2), ("a", 2)]


def test_failed_clips_neither_split_nor_thin_a_play() -> None:
    found = clips("a", None, None, "a")
    failed = [
        c.model_copy(update={"status": ClipStatus.FAILED}) if c.match is None else c for c in found
    ]
    assert [(p.track.key, p.hits) for p in aggregate(failed, PARAMS)] == [("a", 2)]


def test_inferred_clips_do_not_count_as_hits() -> None:
    sequence = clips("x", None, None, "x")
    sequence[1:3] = [
        sequence[0].model_copy(update={"offset_s": clip.offset_s, "status": ClipStatus.INFERRED})
        for clip in sequence[1:3]
    ]
    assert [(p.track.key, p.hits) for p in aggregate(sequence, PARAMS)] == [("x", 2)]


@pytest.mark.parametrize(
    ("sequence", "expected"),
    [
        (("a", None, None, "a"), [("a", 2)]),
        (("a", None, None, None, "a"), []),
    ],
)
def test_two_hits_are_a_play_when_they_match_at_least_half_the_clips_they_span(
    sequence: tuple[str | None, ...], expected: list[tuple[str, int]]
) -> None:
    params = AggregationParams(min_hits=2, max_gap=3, min_density=0.5)
    assert plays(*sequence, params=params) == expected
