from collections.abc import Sequence
from statistics import median

from pydantic import computed_field
from rapidfuzz import fuzz

from audio_scraper.domain.models import Model, ReferenceTrack, Track, TrackPlay
from audio_scraper.domain.text import fold, normalize_name, words

MATCH_THRESHOLD = 85.0


class Pair(Model):
    reference: ReferenceTrack
    play: TrackPlay
    score: float

    @property
    def start_error_s(self) -> float | None:
        start = self.reference.start_s
        return None if start is None else abs(self.play.start_s - start)


class Evaluation(Model):
    pairs: tuple[Pair, ...]
    missed: tuple[ReferenceTrack, ...]
    extra: tuple[TrackPlay, ...]

    @computed_field
    @property
    def recall(self) -> float:
        return _ratio(len(self.pairs), len(self.pairs) + len(self.missed))

    @computed_field
    @property
    def precision(self) -> float:
        return _ratio(len(self.pairs), len(self.pairs) + len(self.extra))

    @computed_field
    @property
    def median_start_error_s(self) -> float | None:
        errors = [e for pair in self.pairs if (e := pair.start_error_s) is not None]
        return median(errors) if errors else None


def evaluate(reference: Sequence[ReferenceTrack], plays: Sequence[TrackPlay]) -> Evaluation:
    remaining, pairs, missed = list(plays), [], []
    for expected in reference:
        scored = [(similarity(expected, play.track), play) for play in remaining]
        score, best = max(scored, key=lambda item: item[0], default=(0.0, None))
        if best and score >= MATCH_THRESHOLD:
            pairs.append(Pair(reference=expected, play=best, score=score))
            remaining.remove(best)
        else:
            missed.append(expected)
    return Evaluation(pairs=tuple(pairs), missed=tuple(missed), extra=tuple(remaining))


def similarity(reference: ReferenceTrack, track: Track) -> float:
    title_ratio = fuzz.token_sort_ratio(_comparable(reference.title), _comparable(track.title))
    return min(_artist_ratio(reference.artist, track.artist), title_ratio)


def _artist_ratio(left: str, right: str) -> float:
    """Allow extra words (a featured artist) unless one name is a single word ("Love")."""
    a, b = _comparable(left), _comparable(right)
    multi_word = min(len(a.split()), len(b.split())) > 1
    return (fuzz.token_set_ratio if multi_word else fuzz.token_sort_ratio)(a, b)


def _comparable(name: str) -> str:
    # Names like "(Untitled)" or "Feat of Clay" normalize to nothing, which never scores a match.
    return normalize_name(name) or words(fold(name))


def _ratio(part: int, whole: int) -> float:
    return part / whole if whole else 0.0
