from dataclasses import dataclass
from pathlib import Path
from urllib.parse import unquote
from uuid import uuid4

from pydantic import JsonValue, TypeAdapter, ValidationError

from audio_scraper.domain.models import ClipResult, Episode, Track, TrackPlay
from audio_scraper.evaluation.score import Evaluation
from audio_scraper.runs import RunRecord


@dataclass(frozen=True, slots=True)
class Artifact[T]:
    filename: str
    adapter: TypeAdapter[T]


EPISODE = Artifact("episode.json", TypeAdapter(Episode))
EPISODES = Artifact("episodes.json", TypeAdapter(list[Episode]))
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
WIKIMEDIA_FILES = Artifact(
    "wikimedia/files.json", TypeAdapter(dict[str, dict[str, JsonValue] | None])
)
MB_SEARCHES = Artifact(
    "musicbrainz/searches.json", TypeAdapter(dict[str, list[dict[str, JsonValue]]])
)
MB_ARTIST_SEARCHES = Artifact(
    "musicbrainz/artist-searches.json", TypeAdapter(dict[str, list[dict[str, JsonValue]]])
)
MB_AREAS = Artifact("musicbrainz/areas.json", TypeAdapter(dict[str, dict[str, JsonValue] | None]))


class UnreadableArtifactError(ValueError):
    """A saved file that is there but cannot be read: truncated, edited, or from an older
    version. Callers choose: missing is not the same as empty."""


class JsonStore:
    def __init__(self, root: Path) -> None:
        self.root = root

    def read[T](self, artifact: Artifact[T]) -> T | None:
        path = self.root / artifact.filename
        if not path.exists():
            return None
        try:
            return artifact.adapter.validate_json(path.read_bytes())
        except (ValidationError, OSError) as error:
            raise UnreadableArtifactError(path) from error

    def write[T](self, artifact: Artifact[T], value: T) -> Path:
        return self.write_bytes(artifact.filename, artifact.adapter.dump_json(value, indent=2))

    def delete[T](self, artifact: Artifact[T]) -> None:
        (self.root / artifact.filename).unlink(missing_ok=True)

    def write_text(self, filename: str, text: str) -> Path:
        return self.write_bytes(filename, text.encode())

    def write_bytes(self, filename: str, data: bytes) -> Path:
        path = self.root / filename
        path.parent.mkdir(parents=True, exist_ok=True)
        # Replace atomically so an interrupted run never leaves a half-written cache behind.
        partial = path.with_name(f".{path.name}.{uuid4().hex}.partial")
        try:
            partial.write_bytes(data)
            partial.replace(path)
        finally:
            partial.unlink(missing_ok=True)
        return path


def run_dirs[T](runs_dir: Path, artifact: Artifact[T]) -> list[Path]:
    """Every episode's run directory that holds the artifact, in a fixed order."""
    return sorted(path.parent for path in runs_dir.glob(f"*/*/{artifact.filename}"))


def episode_dir(runs_dir: Path, episode: Episode) -> Path:
    return runs_dir / episode.source / unquote(episode.external_id).strip("/").replace("/", "__")
