from datetime import UTC, datetime

from audio_scraper.domain.models import ClipResult, Episode, Match, ReferenceTrack, Track, TrackPlay

CLIP_S = 12.0
STEP_S = 30.0


def track(key: str, artist: str = "Artist", title: str | None = None) -> Track:
    return Track(key=key, artist=artist, title=title or f"Song {key}")


def clips(*keys: str | None) -> list[ClipResult]:
    """One clip per key, STEP_S apart; None is a clip with no match."""
    return [
        ClipResult(
            offset_s=index * STEP_S,
            length_s=CLIP_S,
            match=Match(track=track(key), skew=0.0) if key else None,
        )
        for index, key in enumerate(keys)
    ]


def play(
    key: str, start_s: float = 0.0, artist: str = "Artist", title: str | None = None
) -> TrackPlay:
    return TrackPlay(track=track(key, artist, title), start_s=start_s, end_s=start_s + 60, hits=2)


def reference(artist: str, title: str, start_s: int | None = None) -> ReferenceTrack:
    return ReferenceTrack(artist=artist, title=title, start_s=start_s)


def episode(title: str = "Show - 11.12.2026.", published: str = "2026-12-11T11:36:10Z") -> Episode:
    return Episode(
        source="mixcloud",
        external_id="/user/show-11122026/",
        url="https://www.mixcloud.com/user/show-11122026/",
        title=title,
        published_at=datetime.fromisoformat(published).astimezone(UTC),
        duration_s=3600,
    )
