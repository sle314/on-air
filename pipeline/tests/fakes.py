from collections.abc import AsyncIterator, Sequence
from pathlib import Path

from audio_scraper.domain.models import Episode, Match, ReferenceTrack
from audio_scraper.recognition.base import RecognitionError
from audio_scraper.sources.base import ReferenceUnavailableError
from tests.factories import episode, track

FAIL = "!fail"


class FakeSource:
    """audio_file is set per test by the conftest fixture of the same name."""

    name = "fake"
    audio_file: Path | None = None

    def __init__(
        self,
        episodes: Sequence[Episode] = (),
        reference: Sequence[ReferenceTrack] = (),
    ) -> None:
        self.episodes = list(episodes) or [episode()]
        self.reference = list(reference)

    def handles(self, url: str) -> bool:
        return url.startswith("fake://")

    async def episode(self, url: str) -> Episode:
        known = next((e for e in self.episodes if e.url == url), self.episodes[0])
        return known.model_copy(update={"url": url})

    async def account_episodes(self, account: str) -> AsyncIterator[Episode]:
        for found in self.episodes:
            yield found.model_copy(update={"external_id": f"/{account}{found.external_id}"})

    async def audio(self, episode: Episode, target_dir: Path) -> Path:  # noqa: ARG002
        assert self.audio_file is not None, "no audio file set for the fake source"
        return self.audio_file

    async def reference_tracklist(self, episode: Episode) -> list[ReferenceTrack]:
        if episode.url.endswith("broken-reference"):
            raise ReferenceUnavailableError(episode.url)
        return [] if episode.url.endswith("no-reference") else self.reference


class FakeRecognizer:
    """Answers with a scripted track key per call, in order; None means no match and
    FAIL means the recognizer gave up."""

    name = "fake"

    def __init__(self, answers: Sequence[str | None]) -> None:
        self._answers = iter(answers)
        self.calls = 0

    async def recognize(self, audio: bytes) -> Match | None:
        assert audio.startswith(b"fLaC"), "expected a FLAC clip"
        self.calls += 1
        key = next(self._answers)
        if key == FAIL:
            raise RecognitionError(self.name)
        return Match(track=track(key), skew=0.0) if key else None
