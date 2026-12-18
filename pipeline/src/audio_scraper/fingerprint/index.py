import hashlib
import logging
import re
import zipfile
from dataclasses import dataclass
from pathlib import Path
from typing import Self

import numpy as np
from pydantic import TypeAdapter, ValidationError

from audio_scraper.domain.models import Model, Track
from audio_scraper.fingerprint.landmarks import FORMAT, Landmarks, landmarks
from audio_scraper.locks import file_lock
from audio_scraper.storage import Artifact, JsonStore, UnreadableArtifactError

LOG = logging.getLogger(__name__)
UNREADABLE = (ValidationError, OSError, ValueError, KeyError, zipfile.BadZipFile)

# Tolerate one frame of jitter between where a song was indexed and where a clip lands.
JITTER = 1
_UNSAFE = re.compile(r"[^\w.-]")
# Not *.json, so loading never mistakes it for a recording.
SETTLED_FILE = "settled.state"
SETTLED = Artifact(SETTLED_FILE, TypeAdapter(dict[str, str]))
# Which way the recordings were fingerprinted; an index without one predates the marker.
FORMAT_FILE = "format.state"
FORMAT_LOCK = f"{FORMAT_FILE}.lock"
UNMARKED_FORMAT = "1"


class IndexEntry(Model):
    """A recording in the index; origin names where it was heard."""

    track: Track
    origin: str


class FingerprintIndex:
    """Fingerprints of recordings already identified, so a repeat is recognised locally.
    Each recording is a file pair: its landmarks (.npz) and its entry (.json). Settled
    origins are ones never to add again: dropped as wrong, or with nothing to learn."""

    def __init__(self, directory: Path, min_score: int) -> None:
        self._directory = directory
        self._min_score = min_score
        self._recordings: dict[str, tuple[IndexEntry, Landmarks]] = {}
        self._settled: dict[str, str] = {}
        self._tried: dict[str, set[str]] = {}
        self._built: _Lookup | None = None

    @classmethod
    def load(cls, directory: Path, min_score: int) -> Self:
        _set_aside_if_stale(directory)
        index = cls(directory, min_score)
        for origin, key in _read_settled(JsonStore(directory)).items():
            index._settle_in_memory(origin, key)
        for meta in sorted(directory.glob("*.json")):
            try:
                entry = IndexEntry.model_validate_json(meta.read_bytes())
                with np.load(meta.with_suffix(".npz")) as data:
                    marks = Landmarks(data["hashes"], data["times"])
            except UNREADABLE:
                # Skipped, not fatal: the recording is indexed again the next time it plays.
                LOG.warning("index_entry_unreadable", extra={"path": str(meta)}, exc_info=True)
                continue
            if entry.origin not in index._settled:
                index._remember(entry, marks)
        return index

    def __len__(self) -> int:
        return len(self._recordings)

    def holds(self, key: str) -> bool:
        return any(origin in self._recordings for origin in self._tried.get(key, ()))

    def tried_origins_of(self, key: str) -> frozenset[str]:
        """Held, dropped or found unlearnable: every origin of the song not to try again."""
        return frozenset(self._tried.get(key, ()))

    def settled(self, origin: str) -> bool:
        return origin in self._settled

    def settle(self, origin: str, key: str) -> None:
        """Merged into the saved file under a lock, so processes settling at once keep all."""
        self._settle_in_memory(origin, key)
        store = JsonStore(self._directory)
        with file_lock(self._directory / f"{SETTLED_FILE}.lock"):
            store.write(SETTLED, _read_settled(store) | self._settled)

    def add(self, entry: IndexEntry, samples: np.ndarray) -> bool:
        """False when the origin is known already, or the audio has nothing to fingerprint
        (silence, or too short): an empty entry could never match."""
        if entry.origin in self._recordings or entry.origin in self._settled:
            return False
        marks = landmarks(samples)
        if not len(marks):
            return False
        self._directory.mkdir(parents=True, exist_ok=True)
        _mark_format(self._directory)
        stem = self._stem(entry)
        np.savez(stem.parent / f"{stem.name}.npz", hashes=marks.hashes, times=marks.times)
        # The entry file goes last: loading only trusts recordings that have one.
        JsonStore(self._directory).write_text(f"{stem.name}.json", entry.model_dump_json())
        self._remember(entry, marks)
        return True

    def identify(self, samples: np.ndarray) -> IndexEntry | None:
        marks = landmarks(samples)
        if not self._recordings or not len(marks):
            return None
        lookup = self._lookup()
        position, score = lookup.best(marks)
        return lookup.entries[position] if score >= self._min_score else None

    def forget(self, origin: str) -> None:
        recording = self._recordings.pop(origin, None)
        if recording is None:
            return
        entry = recording[0]
        self._built = None
        try:
            self.settle(origin, entry.track.key)
            stem = self._stem(entry)
            for suffix in (".json", ".npz"):
                (stem.parent / f"{stem.name}{suffix}").unlink(missing_ok=True)
        except OSError:
            # Dropped for this run at least; the next audit catches it again if it returns.
            LOG.warning("index_forget_unsaved", extra={"origin": origin}, exc_info=True)

    def _stem(self, entry: IndexEntry) -> Path:
        digest = hashlib.sha256(entry.origin.encode()).hexdigest()[:12]
        return self._directory / f"{_UNSAFE.sub('_', entry.track.key)}-{digest}"

    def _remember(self, entry: IndexEntry, marks: Landmarks) -> None:
        self._recordings[entry.origin] = (entry, marks)
        self._tried.setdefault(entry.track.key, set()).add(entry.origin)
        self._built = None

    def _settle_in_memory(self, origin: str, key: str) -> None:
        self._settled[origin] = key
        self._tried.setdefault(key, set()).add(origin)

    def _lookup(self) -> _Lookup:
        if self._built is None:
            self._built = _Lookup.of(list(self._recordings.values()))
        return self._built


@dataclass(frozen=True)
class _Lookup:
    """Every held landmark sorted by hash, with the recording it came from."""

    hashes: np.ndarray
    positions: np.ndarray
    times: np.ndarray
    entries: list[IndexEntry]

    @classmethod
    def of(cls, recordings: list[tuple[IndexEntry, Landmarks]]) -> Self:
        hashes = np.concatenate([marks.hashes for _, marks in recordings])
        times = np.concatenate([marks.times for _, marks in recordings])
        sizes = [len(marks) for _, marks in recordings]
        positions = np.repeat(np.arange(len(recordings), dtype=np.int32), sizes)
        order = np.argsort(hashes)
        entries = [entry for entry, _ in recordings]
        return cls(hashes[order], positions[order], times[order], entries)

    def best(self, marks: Landmarks) -> tuple[int, int]:
        """The recording most of the clip's hashes agree on at one consistent time offset."""
        first = np.searchsorted(self.hashes, marks.hashes, "left")
        counts = np.searchsorted(self.hashes, marks.hashes, "right") - first
        total = int(counts.sum())
        if not total:
            return 0, 0
        within = np.arange(total) - np.repeat(np.cumsum(counts) - counts, counts)
        found = np.repeat(first, counts) + within
        offsets = self.times[found].astype(np.int64) - np.repeat(marks.times, counts)
        votes = self.positions[found].astype(np.int64) << 32 | (offsets + (1 << 31))
        keys, tally = np.unique(votes, return_counts=True)
        score = tally.copy()
        for shift in (-JITTER, JITTER):
            neighbour = np.searchsorted(keys, keys + shift)
            hit = (neighbour < len(keys)) & (
                keys[np.minimum(neighbour, len(keys) - 1)] == keys + shift
            )
            score[hit] += tally[neighbour[hit]]
        best = int(np.argmax(score))
        return int(keys[best] >> 32), int(score[best])


def _read_settled(store: JsonStore) -> dict[str, str]:
    """A damaged file only loses the memory of what was dropped; it must not stop startup."""
    try:
        return store.read(SETTLED) or {}
    except UnreadableArtifactError:
        LOG.warning("index_settled_unreadable", extra={"path": str(store.root)}, exc_info=True)
        return {}


def _mark_format(directory: Path) -> None:
    marker = directory / FORMAT_FILE
    if marker.exists():
        return
    with file_lock(directory / FORMAT_LOCK):
        if not marker.exists():
            marker.write_text(str(FORMAT))


def _set_aside_if_stale(directory: Path) -> None:
    """Recordings fingerprinted another way barely match new clips, so they are moved to a
    stale-format-<n> folder; settled origins stay, and `audio-scraper index` refingerprints.
    Locked, so a process starting alongside never moves another's fresh recordings."""
    with file_lock(directory / FORMAT_LOCK):
        marker = directory / FORMAT_FILE
        try:
            found = marker.read_text().strip()
        except FileNotFoundError:
            found = UNMARKED_FORMAT
        if found == str(FORMAT):
            return
        recordings = sorted([*directory.glob("*.json"), *directory.glob("*.npz")])
        if recordings:
            aside = directory / f"stale-format-{_UNSAFE.sub('_', found)}"
            aside.mkdir(exist_ok=True)
            moved = sum(_move(path, aside) for path in recordings)
            LOG.warning(
                "index_format_stale",
                extra={"moved_to": str(aside), "files": moved, "rebuild": "audio-scraper index"},
            )
        marker.write_text(str(FORMAT))


def _move(path: Path, folder: Path) -> bool:
    """False when another process removed the file first, e.g. forgetting that recording."""
    try:
        path.replace(folder / path.name)
    except FileNotFoundError:
        return False
    return True
