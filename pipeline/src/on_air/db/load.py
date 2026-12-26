import logging
from collections.abc import Generator
from contextlib import contextmanager

import psycopg
from psycopg import Connection

from on_air import storage
from on_air.catalog.facts import KnownFacts
from on_air.catalog.store import Catalog
from on_air.config import Settings
from on_air.db.catalog import (
    ARTIST_CREDITS,
    TrackWriter,
    fill_missing_keys,
    merge_duplicates,
    rekey_versions,
)
from on_air.db.changes import LoadChanges, changes, snapshot
from on_air.db.facts import apply_facts
from on_air.db.live import LiveSummary, link_band_artists, load_bands
from on_air.db.namesakes import merge_namesakes_again
from on_air.db.rows import episode_row, run_row, show_row
from on_air.db.slugs import TRACK_RECORDINGS, set_slugs
from on_air.db.upsert import (
    ANALYSIS_RUNS,
    EPISODES,
    LISTED_EPISODES,
    SHOWS,
    upsert,
    upsert_many,
)
from on_air.domain.models import Episode, Model
from on_air.domain.shows import Show
from on_air.storage import (
    EPISODE,
    EVALUATION,
    PLAYS,
    RUN,
    JsonStore,
    UnreadableArtifactError,
    run_dirs,
)

LOG = logging.getLogger(__name__)

type Listed = dict[tuple[str, str], tuple[Episode, int]]

INSERT_PLAY = (
    "insert into detections (event_id, track_id, start_s, end_s, hits) values (%s, %s, %s, %s, %s)"
)


class LoadSummary(Model):
    shows: int
    episodes: int
    analysed: int
    plays: int
    skipped: int
    changes: LoadChanges
    live: LiveSummary
    # Songs whose artists stayed as loaded because their artist names are unknown this time.
    kept_credits: int = 0


def load_all(  # noqa: PLR0913 - the load's inputs and its switches, all keyword but two
    conn: Connection,
    settings: Settings,
    catalog: Catalog | None = None,
    facts: KnownFacts | None = None,
    *,
    keep_facts: bool = False,
    by_hand_only: bool = False,
    accept_removals: bool = False,
) -> LoadSummary:
    """Load every show, its listed episodes and every finished run, then every band's saved
    concerts, in one transaction, so readers never see a load half done; safe to repeat. With
    keep_facts, the facts already loaded stay as they are; with by_hand_only, the only concerts
    loaded are those written by hand."""
    tracks = TrackWriter(conn, catalog or Catalog())
    shows = [Show.load(path) for path in sorted(settings.shows_dir.glob("*.toml"))]
    listed: Listed = {}
    damaged_listings = 0
    finished_runs = run_dirs(settings.runs_dir, RUN)
    with _pipelined(conn), conn.transaction():
        before = snapshot(conn)
        names_before = dict(conn.execute("select id, name_key from artists").fetchall())
        recordings_before = dict(conn.execute(TRACK_RECORDINGS).fetchall())
        credits_before = conn.execute(ARTIST_CREDITS).fetchall()
        for show in shows:
            show_id = upsert(conn, SHOWS, show_row(show))
            # A damaged listing leaves its episodes with the show they were loaded with before;
            # new ones join it on the next load with a good listing.
            store = JsonStore(settings.listings_dir / show.slug)
            listing = store.read_cache(storage.EPISODES) or []
            damaged_listings += storage.EPISODES.filename in store.damaged
            upsert_many(conn, LISTED_EPISODES, [episode_row(e, show_id) for e in listing])
            for episode in listing:
                listed[episode.source, episode.external_id] = (episode, show_id)
        loaded = [
            _load_or_skip(conn, JsonStore(run_dir), listed, tracks) for run_dir in finished_runs
        ]
        tracks.checkpoint()
        live = load_bands(
            conn, settings, tracks, by_hand_only=by_hand_only, accept_removals=accept_removals
        )
        fill_missing_keys(conn)
        merge_duplicates(conn, credits_before)
        rekey_versions(conn)
        if keep_facts:
            merge_namesakes_again(conn, names_before)
        else:
            apply_facts(conn, facts or KnownFacts())
        set_slugs(conn, recordings_before)
        link_band_artists(conn)
        after = snapshot(conn)
    return LoadSummary(
        shows=len(shows),
        episodes=len(listed),
        analysed=len(finished_runs) - loaded.count(None),
        plays=sum(plays for plays in loaded if plays is not None),
        skipped=damaged_listings + loaded.count(None) + len(live.unreadable),
        changes=changes(before, after),
        kept_credits=len(tracks.kept_credits),
        live=live,
    )


@contextmanager
def _pipelined(conn: Connection) -> Generator[None]:
    """Statements whose results aren't read don't wait for them, so a distant database costs a
    round trip only where an answer is needed. Statements prepared inside a pipeline can be
    lost to a rolled-back savepoint while psycopg still counts them, so none are prepared."""
    prepare_threshold, conn.prepare_threshold = conn.prepare_threshold, None
    try:
        with conn.pipeline():
            yield
    finally:
        conn.prepare_threshold = prepare_threshold


def _load_or_skip(
    conn: Connection, store: JsonStore, listed: Listed, tracks: TrackWriter
) -> int | None:
    """The run's play count, or None when it is skipped: a damaged or incomplete run, or one
    whose data the database rejects, keeps its plays as they were without holding back the
    rest; any other database error aborts the whole load."""
    tracks.checkpoint()
    try:
        return load_run(conn, store, listed, tracks)
    except UnreadableArtifactError:
        LOG.warning("run_unreadable", extra={"path": str(store.root)}, exc_info=True)
    except psycopg.IntegrityError, psycopg.DataError:
        LOG.warning("run_load_failed", extra={"path": str(store.root)}, exc_info=True)
        tracks.roll_back()
    return None


def load_run(conn: Connection, store: JsonStore, listed: Listed, tracks: TrackWriter) -> int | None:
    """Replace one episode's plays and run in a single savepoint, using its listing so the
    episode keeps the show and air date it was listed with. Every file is read first, so a
    damaged one never leaves the savepoint half done. None when a file it needs is missing."""
    episode, record = store.read(EPISODE), store.read(RUN)
    if episode is None or record is None:
        LOG.warning("run_incomplete", extra={"path": str(store.root)})
        return None
    found = listed.get((episode.source, episode.external_id))
    episode, show_id = found or (episode, None)
    plays, evaluation = store.read(PLAYS) or [], store.read(EVALUATION)
    with conn.transaction():
        table = LISTED_EPISODES if found else EPISODES
        episode_id = upsert(conn, table, episode_row(episode, show_id))
        conn.execute("delete from detections where event_id = %s", (episode_id,))
        track_ids = tracks.ids_of([play.track for play in plays])
        rows = [
            (episode_id, track_id, play.start_s, play.end_s, play.hits)
            for play, track_id in zip(plays, track_ids, strict=True)
        ]
        with conn.cursor() as cursor:
            cursor.executemany(INSERT_PLAY, rows)
        upsert(conn, ANALYSIS_RUNS, run_row(episode_id, record, evaluation))
    return len(plays)
