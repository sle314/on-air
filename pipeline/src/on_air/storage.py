import logging
import os
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Self
from urllib.parse import unquote
from uuid import uuid4

from pydantic import JsonValue, TypeAdapter, ValidationError

from on_air.domain.models import ClipResult, Episode, Track, TrackPlay
from on_air.evaluation.score import Evaluation
from on_air.runs import RunRecord

LOG = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class Artifact[T]:
    filename: str
    adapter: TypeAdapter[T]


EPISODE = Artifact("episode.json", TypeAdapter(Episode))
EPISODES = Artifact("episodes.json", TypeAdapter(list[Episode]))
# The day a show's listing was last read from its source.
LISTED_ON = Artifact("listed-on.json", TypeAdapter(date))
CLIPS = Artifact("clips.json", TypeAdapter(list[ClipResult]))
PLAYS = Artifact("plays.json", TypeAdapter(list[TrackPlay]))
EVALUATION = Artifact("evaluation.json", TypeAdapter(Evaluation))
RUN = Artifact("run.json", TypeAdapter(RunRecord))
TRACK_DETAILS = Artifact("tracks.json", TypeAdapter(dict[str, Track]))
ARTIST_NAMES = Artifact("artists.json", TypeAdapter(dict[str, str | None]))
MB_RECORDINGS = Artifact(
    "musicbrainz/recordings.json", TypeAdapter(dict[str, list[dict[str, JsonValue]]])
)
MB_ARTISTS = Artifact(
    "musicbrainz/artists.json", TypeAdapter(dict[str, dict[str, JsonValue] | None])
)
WIKIDATA_PORTRAITS = Artifact("wikimedia/portraits.json", TypeAdapter(dict[str, str | None]))
WIKIDATA_LOGOS = Artifact("wikimedia/logos.json", TypeAdapter(dict[str, str | None]))
WIKIDATA_DEEZER = Artifact("wikimedia/deezer-ids.json", TypeAdapter(dict[str, str | None]))
DEEZER_ARTISTS = Artifact(
    "deezer/artists.json", TypeAdapter(dict[str, dict[str, JsonValue] | None])
)
WIKIDATA_PLACES = Artifact(
    "wikimedia/places.json", TypeAdapter(dict[str, list[dict[str, JsonValue]]])
)
WIKIMEDIA_FILES = Artifact(
    "wikimedia/files.json", TypeAdapter(dict[str, dict[str, JsonValue] | None])
)
MB_SEARCHES = Artifact(
    "musicbrainz/searches.json", TypeAdapter(dict[str, list[dict[str, JsonValue]]])
)
# Searches asked by the title without its version parts, as every search is now; one saved
# from before, for a title with such parts, is asked again.
MB_PLAIN_SEARCHES = Artifact("musicbrainz/plain-searches.json", TypeAdapter(list[str]))
MB_ARTIST_SEARCHES = Artifact(
    "musicbrainz/artist-searches.json", TypeAdapter(dict[str, list[dict[str, JsonValue]]])
)
DISCOGS_SEARCHES = Artifact("discogs/searches.json", TypeAdapter(dict[str, list[int]]))
DISCOGS_RELEASES = Artifact(
    "discogs/releases.json", TypeAdapter(dict[str, list[dict[str, JsonValue]] | None])
)
DISCOGS_ITEMS = Artifact("discogs/wikidata-items.json", TypeAdapter(dict[str, str | None]))
MB_RECORDING_RELEASES = Artifact(
    "musicbrainz/recording-releases.json", TypeAdapter(dict[str, list[dict[str, JsonValue]]])
)
CAA_RELEASE_GROUPS = Artifact(
    "coverartarchive/release-groups.json", TypeAdapter(dict[str, dict[str, JsonValue] | None])
)
MB_AREAS = Artifact("musicbrainz/areas.json", TypeAdapter(dict[str, dict[str, JsonValue] | None]))
# Damaged answer files set aside that a later complete fetch has asked again; while any other
# is still set aside, a load keeps the facts as they are.
SETTLED_DAMAGE = Artifact("damaged-settled.json", TypeAdapter(list[str]))


class UnreadableArtifactError(ValueError):
    """A saved file that is there but cannot be read: truncated, edited, or from an older
    version. Callers choose: missing is not the same as empty."""


class UnsafeEpisodeIdError(ValueError):
    """An episode id that would name a folder outside its source's runs."""


class JsonStore:
    def __init__(self, root: Path) -> None:
        self.root = root
        # Files read as damaged; each is set aside before it is first written again.
        self.damaged: set[str] = set()

    def read[T](self, artifact: Artifact[T]) -> T | None:
        path = self.root / artifact.filename
        if not path.exists():
            return None
        try:
            return artifact.adapter.validate_json(path.read_bytes())
        except (ValidationError, OSError) as error:
            raise UnreadableArtifactError(path) from error

    def read_cache[T](self, artifact: Artifact[T]) -> T | None:
        """Saved answers, where a damaged file only costs asking again: it reads as missing,
        and is kept aside rather than overwritten, in case it can be mended."""
        try:
            return self.read(artifact)
        except UnreadableArtifactError:
            LOG.warning(
                "cache_file_damaged",
                extra={"path": str(self.root / artifact.filename)},
                exc_info=True,
            )
            self.damaged.add(artifact.filename)
            return None

    def write[T](self, artifact: Artifact[T], value: T) -> Path:
        return self.write_bytes(artifact.filename, artifact.adapter.dump_json(value, indent=2))

    def delete[T](self, artifact: Artifact[T]) -> None:
        (self.root / artifact.filename).unlink(missing_ok=True)

    def write_text(self, filename: str, text: str) -> Path:
        return self.write_bytes(filename, text.encode())

    def write_bytes(self, filename: str, data: bytes) -> Path:
        path = self.root / filename
        if filename in self.damaged and path.exists():
            self._set_aside(path)
        self.damaged.discard(filename)
        path.parent.mkdir(parents=True, exist_ok=True)
        # Replace atomically so an interrupted run never leaves a half-written cache behind.
        partial = path.with_name(f".{path.name}.{uuid4().hex}.partial")
        try:
            partial.write_bytes(data)
            partial.replace(path)
        finally:
            partial.unlink(missing_ok=True)
        return path

    @staticmethod
    def _set_aside(path: Path) -> None:
        stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%S%f")
        kept = path.with_name(f"{path.name}.{stamp}.damaged")
        path.replace(kept)
        LOG.warning("cache_file_set_aside", extra={"path": str(path), "kept_as": str(kept)})


SAVE_EVERY = 25
SAVE_INTERVAL_S = 5.0


class Autosave:
    """Saves after every few changes or seconds, and always on leaving, so an interrupted
    run loses at most a few answers without rewriting a large file after each one."""

    def __init__(
        self,
        save: Callable[[], object],
        *,
        every: int = SAVE_EVERY,
        interval_s: float = SAVE_INTERVAL_S,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._save = save
        self._every = every
        self._interval_s = interval_s
        self._clock = clock
        self._unsaved = 0
        self._saved_at = clock()

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *_: object) -> None:
        self.flush()

    def changed(self) -> None:
        self._unsaved += 1
        if self._unsaved >= self._every or self._clock() - self._saved_at >= self._interval_s:
            self.flush()

    def flush(self) -> None:
        if self._unsaved:
            self._save()
        self._unsaved = 0
        self._saved_at = self._clock()


def run_dirs[T](runs_dir: Path, artifact: Artifact[T]) -> list[Path]:
    """Every episode's run directory that holds the artifact, in a fixed order."""
    return sorted(path.parent for path in runs_dir.glob(f"*/*/{artifact.filename}"))


def episode_dir(runs_dir: Path, episode: Episode) -> Path:
    source_dir = runs_dir / episode.source
    name = unquote(episode.external_id).strip("/").replace("/", "__")
    path = source_dir / name
    if name in {"", ".", ".."} or _normal(path).parent != _normal(source_dir):
        raise UnsafeEpisodeIdError(episode.external_id)
    return path


def _normal(path: Path) -> Path:
    return Path(os.path.normpath(path))
