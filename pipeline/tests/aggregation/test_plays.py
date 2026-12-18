import pytest

from audio_scraper.aggregation.plays import aggregate
from audio_scraper.domain.models import ClipStatus
from audio_scraper.params import AggregationParams
from tests.factories import CLIP_S, STEP_S, clips

PARAMS = AggregationParams(min_hits=2, max_gap=1)


def test_consecutive_matches_become_one_play() -> None:
    found = aggregate(clips("a", "a", "a", "b", "b"), PARAMS)
    assert [(p.track.key, p.start_s, p.end_s, p.hits) for p in found] == [
        ("a", 0.0, 2 * STEP_S + CLIP_S, 3),
        ("b", 3 * STEP_S, 4 * STEP_S + CLIP_S, 2),
    ]


WIDE = AggregationParams(min_hits=2, max_gap=3)
DEFAULT = AggregationParams()
DENSE = AggregationParams(min_hits=2, max_gap=3, min_density=0.5)


@pytest.mark.parametrize(
    ("sequence", "params", "expected"),
    [
        pytest.param(
            ("a", None, "a", None, None, "b", "b"), PARAMS, [("a", 2), ("b", 2)], id="short-gaps"
        ),
        pytest.param(
            ("a", "a", None, None, None, "a", "a"), PARAMS, [("a", 2), ("a", 2)], id="long-gap"
        ),
        pytest.param(("a", "a", "x", "b", "b"), PARAMS, [("a", 2), ("b", 2)], id="single-hit"),
        pytest.param(("a", "a", "x", "a", "a"), PARAMS, [("a", 4)], id="false-match-joined"),
        pytest.param(
            ("a", "a", "x", "a", "a", "a", "x", "a"), WIDE, [("a", 6)], id="recurring-false-match"
        ),
        pytest.param(
            ("a", "b", "a", "b", "a", "b"), WIDE, [("a", 3), ("b", 3)], id="alternating-overlap"
        ),
        pytest.param(("x", None, None, None, "x"), WIDE, [], id="sparse-recurring-match"),
        pytest.param(
            ("a", "a", "b", "b", "a", "a"),
            PARAMS,
            [("a", 2), ("b", 2), ("a", 2)],
            id="short-confirmed-track-between",
        ),
        pytest.param(
            ("a", "a", "b", "b", "a", "a"),
            DEFAULT,
            [("a", 2), ("b", 2), ("a", 2)],
            id="track-between-with-default-params",
        ),
        pytest.param(
            ("a", None, None, "b"),
            AggregationParams(min_hits=1, max_gap=1),
            [("a", 1), ("b", 1)],
            id="min-hits-of-one",
        ),
        pytest.param((None, None), PARAMS, [], id="no-matches"),
        pytest.param(
            ("a", None, None, "a", None, None, "a", None, None, "a"),
            DEFAULT,
            [("a", 4)],
            id="talked-over-every-third-clip",
        ),
        pytest.param(("a", None, None, "a"), DENSE, [("a", 2)], id="two-hits-dense-enough"),
        pytest.param(("a", None, None, None, "a"), DENSE, [], id="two-hits-too-sparse"),
    ],
)
def test_clips_become_plays(
    sequence: tuple[str | None, ...], params: AggregationParams, expected: list[tuple[str, int]]
) -> None:
    assert [(p.track.key, p.hits) for p in aggregate(clips(*sequence), params)] == expected


@pytest.mark.parametrize(
    ("sequence", "params", "expected"),
    [
        pytest.param(
            ("a", "x", "a", "y", "a", "a", "a", "a"),
            PARAMS,
            [("a", 0.0, 6)],
            id="false-matches-early-keep-the-start",
        ),
        pytest.param(
            ("a", "a", "a", "b", "a", "b", "b", "b"),
            DEFAULT,
            [("a", 0, 4), ("b", 3 * STEP_S, 4)],
            id="next-song-starts-at-its-first-match",
        ),
    ],
)
def test_a_play_starts_where_it_really_does(
    sequence: tuple[str | None, ...],
    params: AggregationParams,
    expected: list[tuple[str, float, int]],
) -> None:
    found = aggregate(clips(*sequence), params)
    assert [(p.track.key, p.start_s, p.hits) for p in found] == expected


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
