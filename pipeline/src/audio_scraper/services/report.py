from collections.abc import Iterable
from pathlib import Path

from audio_scraper.domain.models import ClipStatus, ReferenceTrack, TrackPlay
from audio_scraper.domain.text import format_clock
from audio_scraper.evaluation.compare import Evaluation
from audio_scraper.recognition.local import answered_by_index
from audio_scraper.services.analyze import Analysis
from audio_scraper.storage import JsonStore, episode_dir


def save_report(runs_dir: Path, analysis: Analysis) -> Path:
    store = JsonStore(episode_dir(runs_dir, analysis.episode))
    return store.write_text("report.md", render_report(analysis))


def render_report(analysis: Analysis) -> str:
    return "\n\n".join(
        [_summary(analysis), _plays_table(analysis.plays)]
        + (_evaluation(analysis.evaluation) if analysis.evaluation else [])
    )


def _summary(analysis: Analysis) -> str:
    episode, clips = analysis.episode, analysis.clips
    matched = sum(clip.match is not None for clip in clips)
    failed = sum(clip.failed for clip in clips)
    inferred = sum(clip.status is ClipStatus.INFERRED for clip in clips)
    local = answered_by_index(clips)
    return (
        f"# {episode.title}\n\n{episode.url}\n\n"
        f"- Duration: {format_clock(episode.duration_s)}\n"
        f"- Clips with a match: {matched}/{len(clips)} ({_percent(matched / len(clips))})\n"
        f"- Clips recognised from our own index, without Shazam: {local}\n"
        f"- Clips skipped inside a song: {inferred}\n"
        f"- Clips that failed, retried on the next run: {failed}\n"
        f"- Plays: {len(analysis.plays)}"
    )


def _plays_table(plays: Iterable[TrackPlay]) -> str:
    rows = [
        f"| {format_clock(p.start_s)} | {p.track.artist} | {p.track.title} | {p.hits} |"
        for p in plays
    ]
    return "\n".join(
        ["## Tracklist", "", "| Start | Artist | Title | Hits |", "|---|---|---|---|", *rows]
    )


def _evaluation(evaluation: Evaluation) -> list[str]:
    error = evaluation.median_start_error_s
    summary = (
        "## Compared with the Mixcloud tracklist\n\n"
        f"- Recall: {_percent(evaluation.recall)} ({len(evaluation.pairs)} found)\n"
        f"- Precision: {_percent(evaluation.precision)}\n"
        f"- Median start error: {'n/a' if error is None else format_clock(error)}"
    )
    return [
        summary,
        _bullets("Missed", (_reference_line(r) for r in evaluation.missed)),
        _bullets("Not in the Mixcloud tracklist", (_play_line(p) for p in evaluation.extra)),
    ]


def _bullets(title: str, lines: Iterable[str]) -> str:
    return "\n".join([f"### {title}", "", *(f"- {line}" for line in lines)])


def _reference_line(track: ReferenceTrack) -> str:
    start = "" if track.start_s is None else f"{format_clock(track.start_s)} "
    return f"{start}{track.artist} - {track.title}"


def _play_line(play: TrackPlay) -> str:
    return (
        f"{format_clock(play.start_s)} {play.track.artist} - {play.track.title} ({play.hits} hits)"
    )


def _percent(value: float) -> str:
    return f"{value:.0%}"
