-- Copies of one recording found under different Shazam entries are stored as separate plays
-- even when heard in one stretch. A play continues its recording's airing unless it starts
-- further from that airing's end than unmatched clips can stretch one play, another song
-- was heard on enough of the clips between to be a play of its own, or aggregation split the
-- same entry and no other copy reached past it. A cross-fade leaves no gap, so it never splits
-- an airing.
-- Failed clips aren't stored, so copies split by a long failed stretch count twice.
create view airings as
with heard as (
    select
        p.id, p.episode_id, p.track_id, p.start_s, p.end_s, p.hits,
        t.recording,
        coalesce((r.params ->> 'step_s')::double precision, 60) as step_s,
        coalesce((r.params ->> 'clip_s')::double precision, 12) as clip_s,
        coalesce((r.params -> 'aggregation' ->> 'max_gap')::integer, 3) as max_gap,
        coalesce((r.params -> 'aggregation' ->> 'min_hits')::integer, 2) as min_hits
    from plays p
    join tracks t on t.id = p.track_id
    left join analysis_runs r on r.episode_id = p.episode_id
),
reached as (
    select *,
        max(end_s) over (earlier rows between unbounded preceding and 1 preceding) as reached_s,
        lag(track_id) over earlier as previous_copy,
        lag(end_s) over earlier as previous_end,
        step_s * (max_gap + 1) - clip_s as bridged_s,
        step_s * (min_hits - 1) + clip_s as shortest_play_s
    from heard
    window earlier as (partition by episode_id, recording order by start_s, id)
),
flagged as (
    select *,
        reached_s is null
        or start_s > reached_s + bridged_s
        or (previous_copy = track_id and reached_s <= previous_end)
        or exists (
            select from plays other
            join tracks o on o.id = other.track_id
            where other.episode_id = reached.episode_id
                and o.recording <> reached.recording
                and least(other.end_s, reached.start_s - reached.step_s + reached.clip_s)
                    - greatest(other.start_s, reached.reached_s + reached.step_s - reached.clip_s)
                    >= reached.shortest_play_s
        ) as starts_airing
    from reached
),
numbered as (
    select *, count(*) filter (where starts_airing)
        over (partition by episode_id, recording order by start_s, id) as airing
    from flagged
)
select
    episode_id,
    recording,
    (array_agg(track_id order by hits desc, track_id))[1] as track_id,
    min(start_s) as start_s,
    max(end_s) as end_s,
    sum(hits)::integer as hits
from numbered
group by episode_id, recording, airing;

-- Default privileges only cover objects made by the role that set them up.
grant select on airings to audio_scraper_reader;
