from datetime import date
from typing import LiteralString

from psycopg import Connection

from on_air.domain.models import Model

type EpisodeKey = tuple[str, str]
type Songs = tuple[tuple[float, str], ...]

ANALYSED_SONGS: LiteralString = """
    select e.source, e.external_id,
           coalesce(array_agg(array[p.start_s::text, t.recording] order by p.start_s, t.recording)
                    filter (where p.id is not null), '{}')
    from analysis_runs r
    join events e on e.id = r.episode_id
    left join detections p on p.event_id = e.id
    left join tracks t on t.id = p.track_id
    group by e.source, e.external_id
"""


class Snapshot(Model):
    """What a load can add or change, read inside the load's transaction."""

    shows: dict[str, str]
    episodes: dict[EpisodeKey, tuple[str, date]]
    analysed: dict[EpisodeKey, Songs]


class EpisodeChange(Model):
    title: str
    aired: date
    songs: int


class LoadChanges(Model):
    shows: tuple[str, ...] = ()
    listed: tuple[EpisodeChange, ...] = ()
    analysed: tuple[EpisodeChange, ...] = ()
    reanalysed: tuple[EpisodeChange, ...] = ()

    @property
    def nothing(self) -> bool:
        return not (self.shows or self.listed or self.analysed or self.reanalysed)


def snapshot(conn: Connection) -> Snapshot:
    shows = conn.execute("select slug, name from radio_series").fetchall()
    episodes = conn.execute(
        "select source, external_id, title, coalesce(aired_on, published_at::date)"
        " from radio_events"
    ).fetchall()
    analysed = conn.execute(ANALYSED_SONGS).fetchall()
    return Snapshot(
        shows=dict(shows),
        episodes={(source, key): (title, aired) for source, key, title, aired in episodes},
        analysed={
            (source, key): tuple((float(start), recording) for start, recording in songs)
            for source, key, songs in analysed
        },
    )


def changes(before: Snapshot, after: Snapshot) -> LoadChanges:
    """What the load added: new shows and episodes, newly analysed episodes, and analysed
    episodes whose songs changed. Each list is newest first."""

    def change(key: EpisodeKey) -> EpisodeChange:
        title, aired = after.episodes[key]
        return EpisodeChange(title=title, aired=aired, songs=len(after.analysed.get(key, ())))

    def newest_first(keys: list[EpisodeKey]) -> tuple[EpisodeChange, ...]:
        return tuple(sorted(map(change, keys), key=lambda episode: episode.aired, reverse=True))

    return LoadChanges(
        shows=tuple(sorted(name for slug, name in after.shows.items() if slug not in before.shows)),
        listed=newest_first([key for key in after.episodes if key not in before.episodes]),
        analysed=newest_first([key for key in after.analysed if key not in before.analysed]),
        reanalysed=newest_first(
            [
                key
                for key, songs in after.analysed.items()
                if key in before.analysed and before.analysed[key] != songs
            ]
        ),
    )
