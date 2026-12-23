-- The tables take the names 0015 gave them as views, now that no code reads the old ones:
-- shows become series, episodes events, and what recognition detected detections.
-- `analysis_runs.episode_id` keeps its name: only radio episodes are analysed.

drop view radio_plays, radio_events, detections, events, series;
drop view airings;

alter table shows rename to series;
alter table series rename constraint shows_pkey to series_pkey;
alter table series rename constraint shows_slug_key to series_slug_key;
alter table series rename constraint shows_weekday_check to series_weekday_check;
alter sequence shows_id_seq rename to series_id_seq;

alter table episodes rename to events;
alter table events rename column show_id to series_id;
alter table events rename constraint episodes_pkey to events_pkey;
alter table events rename constraint episodes_show_id_fkey to events_series_id_fkey;
alter table events rename constraint episodes_source_external_id_key
    to events_source_external_id_key;
alter index episodes_show_aired rename to events_series_aired;
alter sequence episodes_id_seq rename to events_id_seq;

alter table plays rename to detections;
alter table detections rename column episode_id to event_id;
alter table detections rename constraint plays_pkey to detections_pkey;
alter table detections rename constraint plays_episode_id_fkey to detections_event_id_fkey;
alter table detections rename constraint plays_track_id_fkey to detections_track_id_fkey;
alter table detections rename constraint plays_check to detections_check;
alter table detections rename constraint plays_hits_check to detections_hits_check;
alter index plays_episode_start rename to detections_event_start;
alter index plays_track rename to detections_track;
alter sequence plays_id_seq rename to detections_id_seq;

-- Only radio events so far; concerts will be left out of these, so radio pages read them.
create view radio_events as
select * from events;

-- Copies of one recording heard in one stretch become one play: see 0006_airings.sql.
create view radio_plays as
with heard as (
    select
        p.id, p.event_id, p.track_id, p.start_s, p.end_s, p.hits,
        t.recording,
        coalesce((r.params ->> 'step_s')::double precision, 60) as step_s,
        coalesce((r.params ->> 'clip_s')::double precision, 12) as clip_s,
        coalesce((r.params -> 'aggregation' ->> 'max_gap')::integer, 3) as max_gap,
        coalesce((r.params -> 'aggregation' ->> 'min_hits')::integer, 2) as min_hits
    from detections p
    join tracks t on t.id = p.track_id
    left join analysis_runs r on r.episode_id = p.event_id
),
reached as (
    select *,
        max(end_s) over (earlier rows between unbounded preceding and 1 preceding) as reached_s,
        lag(track_id) over earlier as previous_copy,
        lag(end_s) over earlier as previous_end,
        step_s * (max_gap + 1) - clip_s as bridged_s,
        step_s * (min_hits - 1) + clip_s as shortest_play_s
    from heard
    window earlier as (partition by event_id, recording order by start_s, id)
),
flagged as (
    select *,
        reached_s is null
        or start_s > reached_s + bridged_s
        or (previous_copy = track_id and reached_s <= previous_end)
        or exists (
            select from detections other
            join tracks o on o.id = other.track_id
            where other.event_id = reached.event_id
                and o.recording <> reached.recording
                and least(other.end_s, reached.start_s - reached.step_s + reached.clip_s)
                    - greatest(other.start_s, reached.reached_s + reached.step_s - reached.clip_s)
                    >= reached.shortest_play_s
        ) as starts_airing
    from reached
),
numbered as (
    select *, count(*) filter (where starts_airing)
        over (partition by event_id, recording order by start_s, id) as airing
    from flagged
)
select
    event_id,
    recording,
    (array_agg(track_id order by hits desc, track_id))[1] as track_id,
    min(start_s) as start_s,
    max(end_s) as end_s,
    sum(hits)::integer as hits
from numbered
group by event_id, recording, airing;

-- Default privileges only cover objects made by the role that set them up.
grant select on radio_events, radio_plays to audio_scraper_reader;
