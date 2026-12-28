from collections.abc import AsyncIterator, Iterable, Sequence
from itertools import batched
from pathlib import Path

import httpx

from on_air.catalog.facts import ArtistFacts, ArtistImage, SongFacts
from on_air.catalog.shazam import TrackDetailsError, UnreadableDetailsError
from on_air.domain.models import Episode, Match, ReferenceTrack, Track
from on_air.recognition.base import RecognitionError
from on_air.sources.base import ReferenceUnavailableError
from on_air.throttle import Throttle
from tests.factories import episode, track

FAIL = "!fail"
# Never waits, and backing off cannot slow it either.
UNTHROTTLED = Throttle(0, max_interval_s=0)


class FakeClock:
    """Time that only moves when the throttle sleeps or a test advances it."""

    def __init__(self) -> None:
        self.now = 1000.0
        self.slept: list[float] = []

    def __call__(self) -> float:
        return self.now

    async def sleep(self, delay_s: float) -> None:
        self.slept.append(delay_s)
        self.now += delay_s

    def throttle(self, interval_s: float = 0) -> Throttle:
        return Throttle(interval_s, clock=self, sleep=self.sleep)


def no_progress(_done: int, _total: int) -> None:
    pass


class FakeSource:
    """audio_file is set per test by the conftest fixture fake_source_audio."""

    name = "fake"
    newest_first = True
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


class FakeDetails:
    def __init__(
        self,
        found: dict[str, Track | None],
        failing: frozenset[str] = frozenset(),
        unreadable: frozenset[str] = frozenset(),
    ) -> None:
        self.found = found
        self.failing = failing
        self.unreadable = unreadable
        self.asked: list[str] = []

    async def track(self, key: str) -> Track | None:
        self.asked.append(key)
        if key in self.unreadable:
            raise UnreadableDetailsError(key)
        if key in self.failing:
            raise TrackDetailsError(key)
        return self.found.get(key)


class FakeArtists:
    def __init__(
        self,
        names: dict[str, str],
        *,
        down: bool = False,
        batch: int = 100,
        asked_before_failing: int | None = None,
    ) -> None:
        self.names_by_id = names
        self.down = down
        self.batch = batch
        self.asked_before_failing = asked_before_failing
        self.asked: list[Sequence[str]] = []

    async def name_batches(
        self, ids: Sequence[str]
    ) -> AsyncIterator[tuple[Sequence[str], dict[str, str]]]:
        for batch in batched(ids, self.batch, strict=False):
            self.asked.append(batch)
            if self.down or self.asked_before_failing == len(self.asked) - 1:
                raise httpx.ConnectError(str(batch))
            yield batch, {i: n for i, n in self.names_by_id.items() if i in batch}


class NoFacts:
    """Fact sources that know nothing, recording what they were asked about, and complete
    unless told otherwise."""

    def __init__(self, *, complete: bool = True) -> None:
        self.complete = complete
        self.songs: list[Track] = []
        self.names: list[str] = []
        self.pictured: list[ArtistFacts] = []
        self.placed: list[ArtistFacts] = []

    async def song_facts(self, tracks: Iterable[Track]) -> dict[str, SongFacts]:
        self.songs.extend(tracks)
        return {}

    async def artist_facts(self, names: Iterable[str]) -> dict[str, ArtistFacts]:
        self.names.extend(names)
        return {}

    async def artist_images(self, artists: Iterable[ArtistFacts]) -> dict[str, ArtistImage]:
        self.pictured.extend(artists)
        return {}

    async def artist_countries(self, artists: Iterable[ArtistFacts]) -> dict[str, str]:
        self.placed.extend(artists)
        return {}
