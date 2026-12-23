import psycopg
import pytest
from tests.factories import listed, released, rows, write_run

from on_air.config import Settings
from on_air.db.load import load_all
from on_air.domain.models import TrackPlay

ISRC = "GBUM71405411"


def heard(key: str, start_s: float, end_s: float, isrc: str = ISRC) -> TrackPlay:
    found = released(key, "Queen", f"Somebody To Love {key}", isrc=isrc)
    return found.model_copy(update={"start_s": start_s, "end_s": end_s})


def airings(conn: psycopg.Connection, settings: Settings, plays: list[TrackPlay]) -> list[tuple]:
    """The airings `plays` become, which `radio_plays` must merge exactly as `airings` does."""
    write_run(settings, listed(11), plays)
    load_all(conn, settings)
    merged = rows(
        conn,
        "select t.key, a.start_s, a.end_s, a.hits from airings a"
        " join tracks t on t.id = a.track_id order by a.start_s",
    )
    assert (
        rows(
            conn,
            "select t.key, a.start_s, a.end_s, a.hits from radio_plays a"
            " join tracks t on t.id = a.track_id order by a.start_s",
        )
        == merged
    )
    return merged


def test_copies_back_to_back_are_one_airing(conn: psycopg.Connection, settings: Settings) -> None:
    plays = [heard("a1", 0, 60), heard("a2", 60, 120)]
    assert airings(conn, settings, plays) == [("a1", 0, 120, 4)]


def test_a_long_play_holding_a_short_one_does_not_split_what_follows(
    conn: psycopg.Connection, settings: Settings
) -> None:
    plays = [heard("a1", 0, 400), heard("a2", 60, 72), heard("a3", 450, 500)]
    assert airings(conn, settings, plays) == [("a1", 0, 500, 6)]


OTHER = "USAT21200001"


@pytest.mark.parametrize(
    ("plays", "keys"),
    [
        pytest.param(
            [heard("a1", 0, 60), heard("a2", 72, 84), heard("a3", 96, 156)],
            ["a1"],
            id="alternating-copies-are-one",
        ),
        pytest.param(
            [heard("a1", 0, 72), heard("b1", 120, 252, OTHER), heard("a2", 300, 372)],
            ["a1", "b1", "a2"],
            id="another-song-in-between-keeps-them-apart",
        ),
        pytest.param(
            [heard("a1", 0, 192), heard("b1", 120, 372, OTHER), heard("a2", 420, 492)],
            ["a1", "b1", "a2"],
            id="a-song-begun-inside-a-copy-still-splits-the-next",
        ),
        pytest.param(
            [heard("a1", 0, 132), heard("b1", 60, 192, OTHER), heard("a2", 240, 312)],
            ["a1", "b1"],
            id="one-stray-clip-of-another-song-does-not-split",
        ),
        pytest.param(
            [heard("a1", 0, 132), heard("b1", 60, 312, OTHER), heard("a2", 240, 372)],
            ["a1", "b1"],
            id="a-song-on-one-clip-between-copies-does-not-split",
        ),
        pytest.param(
            [heard("a1", 0, 300), heard("b1", 250, 500, OTHER), heard("a2", 260, 290)],
            ["a1", "b1"],
            id="a-song-overlapping-a-copy-does-not-split-it",
        ),
        # The default params bridge three missed 60 s steps: 228 s past a play's end.
        pytest.param(
            [heard("a1", 0, 60), heard("a2", 289, 349)],
            ["a1", "a2"],
            id="copies-further-apart-than-a-play-bridges-are-two",
        ),
    ],
)
def test_which_plays_join_into_one_airing(
    conn: psycopg.Connection, settings: Settings, plays: list[TrackPlay], keys: list[str]
) -> None:
    assert [key for key, *_ in airings(conn, settings, plays)] == keys


@pytest.mark.parametrize(
    ("plays", "starts"),
    [
        pytest.param(
            [heard("a1", 0, 72), heard("a1", 240, 312)], [0, 240], id="split-by-aggregation"
        ),
        pytest.param(
            [heard("y", 0, 492), heard("x", 60, 192), heard("x", 420, 552)],
            [0],
            id="split-while-another-copy-plays-on",
        ),
        pytest.param(
            [heard("y", 0, 432), heard("x", 60, 192), heard("x", 480, 612)],
            [0],
            id="resuming-on-the-clip-after-another-copy",
        ),
        pytest.param(
            [heard("y", 0, 432), heard("x", 60, 192), heard("x", 540, 672)],
            [0],
            id="one-missed-clip-after-another-copy",
        ),
    ],
)
def test_plays_of_one_entry_join_only_through_another_copy(
    conn: psycopg.Connection, settings: Settings, plays: list[TrackPlay], starts: list[float]
) -> None:
    assert [start for _, start, *_ in airings(conn, settings, plays)] == starts


def test_the_gap_follows_the_run_params(conn: psycopg.Connection, settings: Settings) -> None:
    plays = [heard("a1", 0, 60), heard("a2", 288, 348)]
    assert [key for key, *_ in airings(conn, settings, plays)] == ["a1"]
    conn.execute("update analysis_runs set params = jsonb_set(params, '{step_s}', '30')")
    assert len(rows(conn, "select * from radio_plays")) == 2


def test_a_cover_never_joins_the_original(conn: psycopg.Connection, settings: Settings) -> None:
    plays = [heard("a1", 0, 60), released("c1", "Aretha Franklin", "Somebody To Love")]
    plays[1] = plays[1].model_copy(update={"start_s": 60, "end_s": 120})
    assert [key for key, *_ in airings(conn, settings, plays)] == ["a1", "c1"]
