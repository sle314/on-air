import pytest
from pydantic import JsonValue
from shazamio.exceptions import BadContentType

from audio_scraper.catalog.shazam import ShazamDetails, TrackDetailsError
from tests.factories import SHAZAM_TRACK
from tests.fakes import UNTHROTTLED


class FakeTrackAbout:
    def __init__(self, answer: JsonValue, error: type[Exception] | None = None) -> None:
        self.answer = answer
        self.error = error
        self.asked: list[int] = []

    async def track_about(self, track_id: int) -> JsonValue:
        self.asked.append(track_id)
        if self.error:
            raise self.error
        return self.answer


async def test_details_of_a_song_by_its_shazam_key() -> None:
    client = FakeTrackAbout(SHAZAM_TRACK)
    found = await ShazamDetails(client, UNTHROTTLED).track("shazam:154037463")
    assert found is not None
    assert (found.key, found.genre, found.apple_artist_id) == ("shazam:154037463", "Rock", "171578")
    assert client.asked == [154037463]


async def test_details_skip_keys_that_are_not_shazams() -> None:
    client = FakeTrackAbout(SHAZAM_TRACK)
    details = ShazamDetails(client, UNTHROTTLED)
    assert await details.track("local:abc") is None
    assert await details.track("shazam:x") is None
    assert client.asked == []


@pytest.mark.parametrize(("answer", "error"), [({}, None), (SHAZAM_TRACK, BadContentType)])
async def test_details_failures_are_details_errors(
    answer: JsonValue, error: type[Exception] | None
) -> None:
    details = ShazamDetails(FakeTrackAbout(answer, error), UNTHROTTLED)
    with pytest.raises(TrackDetailsError):
        await details.track("shazam:1")
