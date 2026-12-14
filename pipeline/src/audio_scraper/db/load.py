import logging

from psycopg import Connection

from audio_scraper import storage
from audio_scraper.catalog.store import Catalog
from audio_scraper.config import Settings
from audio_scraper.db.catalog import TrackWriter, merge_duplicates
from audio_scraper.db.rows import episode_row, run_row, show_row
from audio_scraper.db.upsert import ANALYSIS_RUNS, EPISODES, SHOWS, upsert
from audio_scraper.domain.models import Episode, Model
from audio_scraper.domain.shows import Show
from audio_scraper.storage import (
    EPISODE,
    EVALUATION,
    PLAYS,
    RUN,
    JsonStore,
    UnreadableArtifactError,
)

LOG = logging.getLogger(__name__)

type Listed = dict[tuple[str, str], tuple[Episode, int]]

INSERT_PLAY = (
    "insert into plays (episode_id, track_id, start_s, end_s, hits) values (%s, %s, %s, %s, %s)"
)


class LoadSummary(Model):
    shows: int
    episodes: int
    analysed: int
    plays: int


def load_all(conn: Connection, settings: Settings, catalog: Catalog | None = None) -> LoadSummary:
    """Load every show, its listed episodes and every finished run; safe to repeat."""
    tracks = TrackWriter(conn, catalog or Catalog())
    shows = [Show.load(path) for path in sorted(settings.shows_dir.glob("*.toml"))]
    listed: Listed = {}
    for show in shows:
        show_id = upsert(conn, SHOWS, show_row(show))
        for episode in _listing(JsonStore(settings.listings_dir / show.slug)):
            upsert(conn, EPISODES, episode_row(episode, show_id))
            listed[episode.source, episode.external_id] = (episode, show_id)
    run_dirs = sorted(path.parent for path in settings.runs_dir.glob("*/*/run.json"))
    plays = sum(_load_readable(conn, JsonStore(run_dir), listed, tracks) for run_dir in run_dirs)
    with conn.transaction():
        merge_duplicates(conn)
    return LoadSummary(shows=len(shows), episodes=len(listed), analysed=len(run_dirs), plays=plays)


def _listing(store: JsonStore) -> list[Episode]:
    try:
        return store.read(storage.EPISODES) or []
    except UnreadableArtifactError:
        LOG.warning("listing_unreadable", extra={"path": str(store.root)}, exc_info=True)
        return []


def _load_readable(conn: Connection, store: JsonStore, listed: Listed, tracks: TrackWriter) -> int:
    """A damaged run is skipped, so its plays already in the database stay as they were."""
    try:
        return load_run(conn, store, listed, tracks)
    except UnreadableArtifactError:
        LOG.warning("run_unreadable", extra={"path": str(store.root)}, exc_info=True)
        return 0


def load_run(conn: Connection, store: JsonStore, listed: Listed, tracks: TrackWriter) -> int:
    """Replace one episode's plays and run in a single transaction, using its listing so the
    episode keeps the show and air date it was listed with. Every file is read first, so a
    damaged one never leaves the transaction half done."""
    episode, record = store.read(EPISODE), store.read(RUN)
    if episode is None or record is None:
        return 0
    episode, show_id = listed.get((episode.source, episode.external_id), (episode, None))
    plays, evaluation = store.read(PLAYS) or [], store.read(EVALUATION)
    with conn.transaction():
        episode_id = upsert(conn, EPISODES, episode_row(episode, show_id))
        conn.execute("delete from plays where episode_id = %s", (episode_id,))
        rows = [
            (episode_id, tracks.id_of(play.track), play.start_s, play.end_s, play.hits)
            for play in plays
        ]
        with conn.cursor() as cursor:
            cursor.executemany(INSERT_PLAY, rows)
        upsert(conn, ANALYSIS_RUNS, run_row(episode_id, record, evaluation))
    return len(plays)
