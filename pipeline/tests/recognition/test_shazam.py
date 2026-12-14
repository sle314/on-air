from typing import Any

import pytest
from shazamio.exceptions import BadContentType, FailedDecodeJson, RateLimited
from shazamio_core import SignatureError

from audio_scraper.recognition.base import RecognitionError
from audio_scraper.recognition.shazam import ShazamDetails, ShazamRecognizer
from audio_scraper.recognition.shazam_answer import UnexpectedAnswerError, parse_answer
from audio_scraper.throttle import Throttle

ANSWER: dict[str, Any] = {
    "matches": [{"id": "1", "offset": 251.2, "timeskew": -0.0017, "frequencyskew": 0.0021}],
    "track": {
        "key": "154037463",
        "title": "Baba O'Riley",
        "subtitle": "The Who",
        "isrc": "GBUM71405411",
        "url": "https://www.shazam.com/track/154037463/baba-oriley",
        "genres": {"primary": "Rock"},
        "images": {"coverart": "https://img/400.jpg", "coverarthq": "https://img/hq.jpg"},
        "albumadamid": "1440873114",
        "artists": [{"id": "42", "adamid": "171578"}],
        "hub": {
            "actions": [
                {"name": "apple", "type": "applemusicplay", "id": "1440873128"},
                {"name": "apple", "type": "uri", "uri": "https://audio/preview.m4a"},
            ]
        },
        "sections": [
            {
                "metadata": [
                    {"title": "Album", "text": "Who's Next"},
                    {"title": "Label", "text": "Geffen"},
                    {"title": "Released", "text": "1971"},
                ]
            },
            {"type": "VIDEO"},
        ],
    },
}


class FakeShazam:
    def __init__(
        self, answer: dict[str, Any], failures: int = 0, error: type[Exception] = RateLimited
    ) -> None:
        self.answer = answer
        self.failures = failures
        self.error = error
        self.received: list[bytes] = []

    async def recognize(self, audio: bytes) -> dict[str, Any]:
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
    bare = {"key": "1", "title": "Song", "hub": {"actions": [{"name": "no type"}]}}
    match = parse_answer({"matches": [{}], "track": bare})
    assert match is not None
    assert (match.track.genre, match.track.cover_url, match.track.preview_url) == (None,) * 3
    assert (match.track.apple_artist_id, match.song_offset_s) == (None, None)


def test_parse_answer_without_match_is_none() -> None:
    assert parse_answer({"matches": [], "tagid": "x"}) is None
    assert parse_answer({"matches": ANSWER["matches"]}) is None


def test_parse_answer_rejects_an_error_body() -> None:
    with pytest.raises(UnexpectedAnswerError):
        parse_answer({"error": "internal"})


async def test_recognizer_sends_audio_and_parses_answer() -> None:
    client = FakeShazam(ANSWER)
    match = await ShazamRecognizer(client, Throttle(0, max_interval_s=0)).recognize(b"wav")
    assert client.received == [b"wav"]
    assert match is not None
    assert match.track.artist == "The Who"


@pytest.mark.parametrize("error", [RateLimited, FailedDecodeJson, BadContentType, TimeoutError])
async def test_recognizer_retries_transient_failures(error: type[Exception]) -> None:
    client = FakeShazam(ANSWER, failures=2, error=error)
    assert (
        await ShazamRecognizer(client, Throttle(0, max_interval_s=0)).recognize(b"wav") is not None
    )
    assert len(client.received) == 3


def test_parse_answer_tolerates_null_skew_and_missing_artist() -> None:
    track = {key: value for key, value in ANSWER["track"].items() if key != "subtitle"}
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
        await ShazamRecognizer(client, Throttle(0, max_interval_s=0)).recognize(b"wav")


async def test_error_bodies_fail_without_backoff_retries() -> None:
    client = FakeShazam({"error": "rejected"})
    with pytest.raises(RecognitionError):
        await ShazamRecognizer(client, Throttle(0, max_interval_s=0)).recognize(b"wav")
    assert len(client.received) == 1


async def test_rate_limits_slow_the_pace_and_successes_ease_it() -> None:
    throttle = Throttle(0, max_interval_s=0.01)
    await ShazamRecognizer(FakeShazam(ANSWER, failures=2), throttle).recognize(b"wav")
    assert 0 < throttle.interval_s <= 0.01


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
def test_parse_answer_rejects_any_malformed_match(answer: dict[str, object]) -> None:
    with pytest.raises(UnexpectedAnswerError):
        parse_answer(answer)


class FakeTrackAbout:
    def __init__(self, answer: dict[str, Any], error: type[Exception] | None = None) -> None:
        self.answer = answer
        self.error = error
        self.asked: list[int] = []

    async def track_about(self, track_id: int) -> dict[str, Any]:
        self.asked.append(track_id)
        if self.error:
            raise self.error
        return self.answer


async def test_details_of_a_song_by_its_shazam_key() -> None:
    client = FakeTrackAbout(ANSWER["track"])
    found = await ShazamDetails(client, Throttle(0, max_interval_s=0)).track("shazam:154037463")
    assert found is not None
    assert (found.key, found.genre, found.apple_artist_id) == ("shazam:154037463", "Rock", "171578")
    assert client.asked == [154037463]


async def test_details_skip_keys_that_are_not_shazams() -> None:
    client = FakeTrackAbout(ANSWER["track"])
    details = ShazamDetails(client, Throttle(0, max_interval_s=0))
    assert await details.track("local:abc") is None
    assert await details.track("shazam:x") is None
    assert client.asked == []


@pytest.mark.parametrize(("answer", "error"), [({}, None), (ANSWER["track"], BadContentType)])
async def test_details_failures_are_recognition_errors(
    answer: dict[str, Any], error: type[Exception] | None
) -> None:
    details = ShazamDetails(FakeTrackAbout(answer, error), Throttle(0, max_interval_s=0))
    with pytest.raises(RecognitionError):
        await details.track("shazam:1")
