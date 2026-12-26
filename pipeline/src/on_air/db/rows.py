from psycopg.types.json import Jsonb

from on_air.catalog.artist_names import display_name
from on_air.catalog.credits import Credit, recording_key, song_key
from on_air.domain.models import Episode, Track
from on_air.domain.shows import Show
from on_air.evaluation.score import Evaluation
from on_air.runs import RunRecord


def show_row(show: Show) -> dict[str, object]:
    return {
        "slug": show.slug,
        "name": show.name,
        "source": show.source,
        "account": show.account,
        "weekday": show.weekday,
        "description": show.description,
        "image_url": show.image_url,
    }


def episode_row(episode: Episode, show_id: int | None) -> dict[str, object]:
    row = episode.model_dump()
    return {**row, "tags": list(episode.tags), "series_id": show_id}


def run_row(episode_id: int, record: RunRecord, evaluation: Evaluation | None) -> dict[str, object]:
    return {
        "episode_id": episode_id,
        "params": Jsonb(record.params.model_dump(mode="json")),
        "clips": record.clips,
        "failed": record.failed,
        "clips_from_index": record.from_index,
        "failed_at": list(record.failed_at),
        "recall": evaluation.recall if evaluation else None,
        "precision": evaluation.precision if evaluation else None,
    }


APPLE_MUSIC = "apple_music"
_EXTERNAL_IDS = {"apple_track_id", "apple_album_id", "apple_artist_id"}


def track_row(track: Track) -> dict[str, object]:
    """What describes the song; the ids other services give it go to track_ids."""
    described = track.model_dump(exclude=_EXTERNAL_IDS)
    return {
        **described,
        "artist": display_name(track.artist),
        "recording": recording_key(track),
        "song_key": song_key(track),
    }


def track_ids(track: Track) -> list[tuple[str, str, str]]:
    found = (("track", track.apple_track_id), ("album", track.apple_album_id))
    return [(APPLE_MUSIC, kind, external_id) for kind, external_id in found if external_id]


def artist_row(credit: Credit) -> dict[str, object]:
    return {"key": credit.key, "name": credit.name, "name_key": credit.name_key}
