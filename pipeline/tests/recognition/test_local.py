from pathlib import Path

import pytest

from on_air.audio.ffmpeg import decode_samples, extract_clip
from on_air.domain.models import ClipResult, ClipStatus, Match, Track
from on_air.fingerprint.index import FingerprintIndex, IndexEntry
from on_air.recognition.index_answers import answered_by_index
from on_air.recognition.local import IndexRecognizer, LocalFirst
from tests.factories import track
from tests.fakes import FAIL, FakeRecognizer


class Known:
    name = "index"

    def __init__(self, key: str | None) -> None:
        self.key = key

    async def recognize(self, _audio: bytes) -> Match | None:
        return Match(track=track(self.key), skew=0, recognized_by="index") if self.key else None


async def test_local_answer_skips_the_remote_recognizer() -> None:
    remote = FakeRecognizer([])
    match = await LocalFirst(Known("a"), remote).recognize(b"fLaC")
    assert match is not None
    assert (match.track.key, match.recognized_by, remote.calls) == ("a", "index", 0)


async def test_unknown_clips_go_to_the_remote_recognizer() -> None:
    remote = FakeRecognizer(["b", None])
    chain = LocalFirst(Known(None), remote)
    match = await chain.recognize(b"fLaC")
    assert match is not None
    assert (match.track.key, match.recognized_by, chain.name) == ("b", "fake", "fake")
    assert await chain.recognize(b"fLaC") is None


async def test_audit_checks_every_nth_local_answer(caplog: pytest.LogCaptureFixture) -> None:
    remote = FakeRecognizer(["a", "b", None])
    chain = LocalFirst(Known("a"), remote, audit_every=2)
    answers = [await chain.recognize(b"fLaC") for _ in range(6)]
    assert remote.calls == 3
    assert [(m.track.key, m.recognized_by) for m in answers if m] == [
        ("a", "index"),
        ("a", "index,audited"),
        ("a", "index"),
        ("b", "fake"),
        ("a", "index"),
        ("a", "index"),
    ]
    assert [r.message for r in caplog.records] == ["index_audit_disagreed"]


async def test_a_failed_audit_keeps_the_index_answer() -> None:
    match = await LocalFirst(Known("a"), FakeRecognizer([FAIL]), audit_every=1).recognize(b"fLaC")
    assert match is not None
    assert (match.track.key, match.recognized_by) == ("a", "index")


def test_inferred_copies_of_an_index_answer_are_not_counted() -> None:
    asked = ClipResult(
        offset_s=0, length_s=12, match=Match(track=track("a"), skew=0, recognized_by="index")
    )
    copy = asked.model_copy(update={"offset_s": 60, "status": ClipStatus.INFERRED})
    assert answered_by_index([asked, copy]) == 1


async def test_a_disagreement_reports_the_wrong_local_answer() -> None:
    heard: list[str] = []
    chain = LocalFirst(
        Known("a"), FakeRecognizer(["b"]), 1, on_disagreement=lambda m: heard.append(m.track.key)
    )
    await chain.recognize(b"fLaC")
    assert heard == ["a"]


async def test_the_index_forgets_the_recording_behind_a_wrong_answer(
    tmp_path: Path, music_file: Path
) -> None:
    index = FingerprintIndex(tmp_path, min_score=20)
    samples = await decode_samples(music_file.read_bytes())
    index.add(IndexEntry(track=track("a"), origin="ep@0"), samples[: 16_000 * 50])
    recognizer = IndexRecognizer(index)
    clip = await extract_clip(music_file, 5, 12)
    match = await recognizer.recognize(clip)
    assert match is not None
    assert match.index_origin == "ep@0"
    recognizer.forget(match)
    recognizer.forget(match.model_copy(update={"index_origin": None}))
    assert await recognizer.recognize(clip) is None


class Remote:
    name = "fake"

    def __init__(self, found: Track) -> None:
        self.found = found

    async def recognize(self, _audio: bytes) -> Match | None:
        return Match(track=self.found, skew=0, recognized_by=self.name)


@pytest.mark.parametrize(
    ("remote", "forgotten"),
    [
        (track("b", title="Song a - 2011 Remaster"), False),
        (track("b", title="Song a").model_copy(update={"isrc": "GBAAA0000001"}), False),
        (track("b", artist="Someone Else", title="Song a"), True),
        (track("b", title="Song b"), True),
    ],
    ids=["remaster", "another-entry", "cover", "another-song"],
)
async def test_only_another_song_makes_the_index_forget(remote: Track, *, forgotten: bool) -> None:
    heard: list[str] = []
    chain = LocalFirst(
        Known("a"), Remote(remote), 1, on_disagreement=lambda m: heard.append(m.track.key)
    )
    match = await chain.recognize(b"fLaC")
    assert match is not None
    assert match.track == remote
    assert heard == (["a"] if forgotten else [])
