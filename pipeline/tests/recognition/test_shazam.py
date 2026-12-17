import pytest
from pydantic import JsonValue
from shazamio.exceptions import BadContentType, FailedDecodeJson, RateLimited
from shazamio_core import SignatureError

from audio_scraper.recognition.base import RecognitionError
from audio_scraper.recognition.shazam import ShazamRecognizer
from audio_scraper.recognition.shazam_answer import UnexpectedAnswerError, parse_answer
from audio_scraper.throttle import Throttle
from tests.factories import SHAZAM_TRACK
from tests.fakes import UNTHROTTLED

MATCHES: list[JsonValue] = [
    {"id": "1", "offset": 251.2, "timeskew": -0.0017, "frequencyskew": 0.0021}
]
ANSWER: dict[str, JsonValue] = {"matches": MATCHES, "track": SHAZAM_TRACK}


class FakeShazam:
    def __init__(
        self, answer: JsonValue, failures: int = 0, error: type[Exception] = RateLimited
    ) -> None:
        self.answer = answer
        self.failures = failures
        self.error = error
        self.received: list[bytes] = []

    async def recognize(self, audio: bytes) -> JsonValue:
        self.received.append(audio)
        if len(self.received) <= self.failures:
            raise self.error
        return self.answer


def test_parse_answer_maps_track_and_skew() -> None:
    match = parse_answer(ANSWER)
    assert match is not None
    assert match.skew == 0.0021
    assert match.song_offset_s == 251.2
    assert match.track.model_dump() == {
        "key": "shazam:154037463",
        "title": "Baba O'Riley",
        "artist": "The Who",
        "isrc": "GBUM71405411",
        "album": "Who's Next",
        "label": "Geffen",
        "released": "1971",
        "url": "https://www.shazam.com/track/154037463/baba-oriley",
        "genre": "Rock",
        "cover_url": "https://img/hq.jpg",
        "preview_url": "https://audio/preview.m4a",
        "apple_track_id": "1440873128",
        "apple_album_id": "1440873114",
        "apple_artist_id": "171578",
    }


def test_parse_answer_tolerates_missing_extras() -> None:
    bare: JsonValue = {"key": "1", "title": "Song", "hub": {"actions": [{"name": "no type"}]}}
    match = parse_answer({"matches": [{}], "track": bare})
    assert match is not None
    assert (match.track.genre, match.track.cover_url, match.track.preview_url) == (None,) * 3
    assert (match.track.apple_artist_id, match.song_offset_s) == (None, None)


def test_parse_answer_without_match_is_none() -> None:
    assert parse_answer({"matches": [], "tagid": "x"}) is None


@pytest.mark.parametrize("track", [None, {}])
def test_matches_without_a_track_are_not_taken_for_no_match(track: JsonValue) -> None:
    answer: JsonValue = (
        {"matches": MATCHES} if track is None else {"matches": MATCHES, "track": track}
    )
    with pytest.raises(UnexpectedAnswerError):
        parse_answer(answer)


def test_parse_answer_rejects_an_error_body() -> None:
    with pytest.raises(UnexpectedAnswerError):
        parse_answer({"error": "internal"})


async def test_recognizer_sends_audio_and_parses_answer() -> None:
    client = FakeShazam(ANSWER)
    match = await ShazamRecognizer(client, UNTHROTTLED).recognize(b"wav")
    assert client.received == [b"wav"]
    assert match is not None
    assert match.track.artist == "The Who"


@pytest.mark.parametrize("error", [RateLimited, FailedDecodeJson, BadContentType, TimeoutError])
async def test_recognizer_retries_transient_failures(error: type[Exception]) -> None:
    client = FakeShazam(ANSWER, failures=2, error=error)
    assert await ShazamRecognizer(client, UNTHROTTLED).recognize(b"wav") is not None
    assert len(client.received) == 3


def test_parse_answer_tolerates_null_skew_and_missing_artist() -> None:
    track = {key: value for key, value in SHAZAM_TRACK.items() if key != "subtitle"}
    match = parse_answer({"matches": [{"timeskew": None}], "track": track})
    assert match is not None
    assert (match.skew, match.track.artist) == (0.0, "")


async def test_undecodable_clip_counts_as_no_match() -> None:
    assert (
        await ShazamRecognizer(
            FakeShazam(ANSWER, failures=1, error=SignatureError), Throttle(0)
        ).recognize(b"")
        is None
    )


async def test_recognizer_gives_up_with_recognition_error() -> None:
    client = FakeShazam(ANSWER, failures=99)
    with pytest.raises(RecognitionError):
        await ShazamRecognizer(client, UNTHROTTLED).recognize(b"wav")


async def test_error_bodies_fail_without_backoff_retries() -> None:
    client = FakeShazam({"error": "rejected"})
    with pytest.raises(RecognitionError):
        await ShazamRecognizer(client, UNTHROTTLED).recognize(b"wav")
    assert len(client.received) == 1


async def test_rate_limits_slow_the_pace_and_successes_ease_it() -> None:
    throttle = Throttle(0, max_interval_s=0.01)
    await ShazamRecognizer(FakeShazam(ANSWER, failures=2), throttle).recognize(b"wav")
    assert throttle.interval_s == pytest.approx(0.01 * 0.9)


def test_parse_answer_rejects_a_track_without_a_title() -> None:
    with pytest.raises(UnexpectedAnswerError):
        parse_answer({"matches": [{}], "track": {"key": "1"}})


@pytest.mark.parametrize(
    "answer",
    [
        {"matches": {"0": {}}, "track": {"key": "1", "title": "Song"}},
        {"matches": ["x"], "track": {"key": "1", "title": "Song"}},
        {"matches": [{}], "track": {"key": "1", "title": None}},
        {"matches": [{"offset": "soon"}], "track": {"key": "1", "title": "Song"}},
    ],
)
def test_parse_answer_rejects_any_malformed_match(answer: JsonValue) -> None:
    with pytest.raises(UnexpectedAnswerError):
        parse_answer(answer)
