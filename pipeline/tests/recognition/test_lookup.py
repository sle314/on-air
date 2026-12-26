from pathlib import Path

import pytest

from on_air.domain.models import ClipResult
from on_air.failures import MAX_FAILURES_IN_A_ROW
from on_air.fingerprint.index import FingerprintIndex
from on_air.recognition.base import RecognizerUnavailableError
from on_air.recognition.local import IndexRecognizer
from on_air.recognition.lookup import ClipLookup
from tests.fakes import FAIL, FakeRecognizer


async def test_known_results_neither_break_nor_lengthen_a_run_of_failures(
    audio_file: Path,
) -> None:
    known = {offset: ClipResult(offset_s=offset, length_s=12) for offset in (20.0, 60.0)}
    lookup = ClipLookup(audio_file, 12, FakeRecognizer([FAIL, FAIL, FAIL]), known)
    results = [await lookup(offset) for offset in (0.0, 20.0, 40.0, 60.0)]
    assert [result.failed for result in results] == [True, False, True, False]
    with pytest.raises(RecognizerUnavailableError):
        await lookup(80.0)


async def test_an_undecodable_clip_fails_without_counting_against_the_recognizer(
    tmp_path: Path,
) -> None:
    broken = tmp_path / "broken.mp3"
    broken.write_bytes(b"not audio")
    lookup = ClipLookup(broken, 12, FakeRecognizer([]), {})
    results = [await lookup(float(offset)) for offset in range(MAX_FAILURES_IN_A_ROW + 1)]
    assert all(result.failed and result.match is None for result in results)


async def test_the_index_passes_on_audio_it_cannot_decode(tmp_path: Path) -> None:
    recognizer = IndexRecognizer(FingerprintIndex(tmp_path, min_score=20))
    assert await recognizer.recognize(b"not audio") is None
