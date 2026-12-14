from pathlib import Path

from audio_scraper.domain.models import ClipResult
from audio_scraper.fingerprint.index import FingerprintIndex
from audio_scraper.recognition.local import IndexRecognizer
from audio_scraper.recognition.lookup import ClipLookup
from tests.fakes import FAIL, FakeRecognizer


async def test_known_results_break_a_run_of_failures(audio_file: Path) -> None:
    known = {offset: ClipResult(offset_s=offset, length_s=12) for offset in (20.0, 60.0)}
    lookup = ClipLookup(audio_file, 12, FakeRecognizer([FAIL, FAIL, FAIL]), known)
    results = [await lookup(offset) for offset in (0.0, 20.0, 40.0, 60.0, 80.0)]
    assert [result.failed for result in results] == [True, False, True, False, True]


async def test_an_undecodable_clip_is_no_match(tmp_path: Path) -> None:
    broken = tmp_path / "broken.mp3"
    broken.write_bytes(b"not audio")
    lookup = ClipLookup(broken, 12, FakeRecognizer([]), {})
    result = await lookup(0.0)
    assert (result.failed, result.match) == (False, None)


async def test_the_index_passes_on_audio_it_cannot_decode(tmp_path: Path) -> None:
    recognizer = IndexRecognizer(FingerprintIndex(tmp_path, min_score=20))
    assert await recognizer.recognize(b"not audio") is None
