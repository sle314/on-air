import threading
import time
from pathlib import Path

import httpx
import pytest
import respx
from pydantic import SecretStr

from audio_scraper.recognition.acrcloud import (
    ACRCloudRecognizer,
    BudgetSpentError,
    Credentials,
    RequestBudget,
)
from audio_scraper.recognition.base import RecognitionError, RecognizerUnavailableError
from audio_scraper.storage import Artifact, JsonStore, UnreadableArtifactError
from audio_scraper.throttle import Throttle

HOST = "identify-eu-west-1.acrcloud.com"
URL = f"https://{HOST}/v1/identify"
CREDENTIALS = Credentials(host=HOST, access_key=SecretStr("key"), secret=SecretStr("secret"))
MATCHED = {
    "status": {"code": 0, "msg": "Success"},
    "metadata": {
        "music": [
            {
                "acrid": "abc",
                "title": "Ne lomite mi bagrenje",
                "artists": [{"name": "Đorđe Balašević"}],
                "album": {"name": "003"},
                "label": "PGP RTB",
                "release_date": "1985-01-01",
                "genres": [{"name": "Pop"}],
                "external_ids": {"isrc": ["YUA018500001"]},
                "play_offset_ms": 61500,
            }
        ]
    },
}


def recognizer(
    tmp_path: Path, limit: int = 10, throttle: Throttle | None = None
) -> ACRCloudRecognizer:
    budget = RequestBudget(JsonStore(tmp_path), limit)
    return ACRCloudRecognizer(
        httpx.AsyncClient(),
        CREDENTIALS,
        throttle or Throttle(0),
        budget,
        clock=lambda: 1765000000.7,
    )


@respx.mock
async def test_a_match_becomes_a_track_and_the_request_is_signed(tmp_path: Path) -> None:
    route = respx.post(URL).respond(json=MATCHED)
    match = await recognizer(tmp_path).recognize(b"fLaC clip")
    assert match is not None
    assert match.track.model_dump(exclude_none=True) == {
        "key": "acrcloud:abc",
        "title": "Ne lomite mi bagrenje",
        "artist": "Đorđe Balašević",
        "album": "003",
        "label": "PGP RTB",
        "released": "1985-01-01",
        "genre": "Pop",
        "isrc": "YUA018500001",
    }
    assert (match.song_offset_s, match.recognized_by) == (61.5, "acrcloud")
    body = route.calls.last.request.content
    assert b'name="sample"' in body
    assert b'name="timestamp"\r\n\r\n1765000000\r\n' in body
    assert b'name="signature"\r\n\r\nvUuqH04CHKM4JHWR3SkDnba5nlg=\r\n' in body


@pytest.mark.parametrize("code", [1001, 2004])
@respx.mock
async def test_no_result_or_no_fingerprint_is_no_match(tmp_path: Path, code: int) -> None:
    respx.post(URL).respond(json={"status": {"code": code, "msg": "No result"}})
    assert await recognizer(tmp_path).recognize(b"clip") is None


@respx.mock
async def test_a_single_isrc_is_taken_as_it_is(tmp_path: Path) -> None:
    music = {"acrid": "abc", "title": "Song", "external_ids": {"isrc": "YUA018500002"}}
    respx.post(URL).respond(json={"status": {"code": 0}, "metadata": {"music": [music]}})
    match = await recognizer(tmp_path).recognize(b"clip")
    assert match is not None
    assert match.track.isrc == "YUA018500002"


@respx.mock
async def test_success_without_any_music_fails_the_clip(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    respx.post(URL).respond(json={"status": {"code": 0}, "metadata": {"music": []}})
    with pytest.raises(RecognitionError):
        await recognizer(tmp_path).recognize(b"clip")
    assert [r.message for r in caplog.records] == ["acrcloud_refused"]


async def no_sleep(_delay_s: float) -> None:
    pass


@respx.mock
async def test_a_spent_account_stops_the_scan_and_errors_fail_the_clip(tmp_path: Path) -> None:
    respx.post(URL).mock(
        side_effect=[
            httpx.Response(200, json={"status": {"code": 3003, "msg": "Limit exceeded"}}),
            httpx.Response(200, json={"status": {"code": 3015, "msg": "QPS limit"}}),
            httpx.Response(500),
        ]
    )
    throttle = Throttle(0, clock=lambda: 0, sleep=no_sleep)
    acrcloud = recognizer(tmp_path, throttle=throttle)
    with pytest.raises(RecognizerUnavailableError):
        await acrcloud.recognize(b"clip")
    assert throttle.interval_s == 0
    with pytest.raises(RecognitionError):
        await acrcloud.recognize(b"clip")
    assert throttle.interval_s == 2.0
    with pytest.raises(RecognitionError):
        await acrcloud.recognize(b"clip")
    assert throttle.interval_s == 2.0


@respx.mock
async def test_never_sends_more_than_the_budget_across_runs(tmp_path: Path) -> None:
    route = respx.post(URL).respond(json={"status": {"code": 1001, "msg": "No result"}})
    await recognizer(tmp_path, limit=2).recognize(b"clip")
    await recognizer(tmp_path, limit=2).recognize(b"clip")
    with pytest.raises(BudgetSpentError):
        await recognizer(tmp_path, limit=2).recognize(b"clip")
    assert route.call_count == 2


def test_a_write_cut_short_keeps_the_count_before_it(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    budget = RequestBudget(JsonStore(tmp_path), 10)
    budget.spend()

    def cut_short(path: Path, data: bytes | str) -> int:
        with path.open("wb") as file:
            file.write((data if isinstance(data, bytes) else data.encode())[:3])
        message = "disk full"
        raise OSError(message)

    monkeypatch.setattr(Path, "write_bytes", cut_short)
    monkeypatch.setattr(Path, "write_text", cut_short)
    with pytest.raises(OSError, match="disk full"):
        budget.spend()
    monkeypatch.undo()
    assert budget.used == 1


def test_a_damaged_count_is_unreadable_not_none_sent(tmp_path: Path) -> None:
    budget = RequestBudget(JsonStore(tmp_path), 10)
    (tmp_path / "acrcloud-requests.json").write_text('{"used": ')
    with pytest.raises(UnreadableArtifactError):
        budget.spend()


class SlowStore(JsonStore):
    """Reads slowly, so two runs spending at once would both read the same count."""

    def read[T](self, artifact: Artifact[T]) -> T | None:
        found = super().read(artifact)
        time.sleep(0.1)
        return found


def test_two_runs_at_once_never_overdraw_the_budget(tmp_path: Path) -> None:
    def spend() -> None:
        RequestBudget(SlowStore(tmp_path), 10).spend()

    runs = [threading.Thread(target=spend) for _ in range(2)]
    for run in runs:
        run.start()
    for run in runs:
        run.join()
    assert RequestBudget(JsonStore(tmp_path), 10).used == 2


@respx.mock
@pytest.mark.parametrize(("status", "interval_s"), [(429, 2.0), (500, 0)])
async def test_only_a_refused_request_slows_the_pace(
    tmp_path: Path, status: int, interval_s: float
) -> None:
    respx.post(URL).respond(status)
    throttle = Throttle(0)
    with pytest.raises(RecognitionError):
        await recognizer(tmp_path, throttle=throttle).recognize(b"clip")
    assert throttle.interval_s == interval_s
