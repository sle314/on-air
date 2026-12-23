-- Bands and their concerts share series and events with radio shows and episodes. Where
-- a concert's data came from is kept only as each row's source, its id there and the
-- concert's address, the way episodes keep theirs: no table depends on one provider.

alter table series
    add column kind text not null default 'radio' check (kind in ('radio', 'live')),
    -- The artist a live series is of; kept apart from the slug, which may differ.
    add column artist_id bigint references artists (id) on delete set null;

alter table events
    add column kind text not null default 'radio' check (kind in ('radio', 'concert')),
    alter column published_at drop not null,
    alter column duration_s drop not null,
    add constraint events_radio_check
        check (kind <> 'radio' or (published_at is not null and duration_s is not null));

create table cities (
    id bigint generated always as identity primary key,
    name text not null,
    state text,
    -- ISO 3166-1 alpha-2, as artists' countries are.
    country text,
    source text not null,
    external_id text not null,
    unique (source, external_id)
);

create table venues (
    id bigint generated always as identity primary key,
    name text not null,
    city_id bigint references cities (id),
    source text not null,
    external_id text not null,
    unique (source, external_id)
);

create table tours (
    id bigint generated always as identity primary key,
    series_id bigint not null references series (id) on delete cascade,
    name text not null,
    unique (series_id, name)
);

alter table events
    add column venue_id bigint references venues (id),
    add column tour_id bigint references tours (id) on delete set null,
    -- Which of a band's concerts on one date this is, from 0: the tie-break when ordering.
    add column day_order smallint,
    add column note text;

create table event_sets (
    event_id bigint not null references events (id) on delete cascade,
    number smallint not null,
    name text,
    -- Which encore, from 1; null for a set played before any encore.
    encore smallint check (encore > 0),
    primary key (event_id, number)
);

create table event_songs (
    event_id bigint not null,
    position smallint not null,
    set_number smallint not null,
    -- The song, by whoever wrote it; none for one played from tape or with no name, which
    -- is shown but never counted.
    track_id bigint references tracks (id),
    -- As listed, so a song with no track can still be shown.
    title text not null,
    artist text,
    tape boolean not null default false,
    guest text,
    note text,
    primary key (event_id, position),
    foreign key (event_id, set_number) references event_sets (event_id, number) on delete cascade
);
create index event_songs_track on event_songs (track_id);

-- Radio pages read these, so bands and their concerts stay out of them.
create view radio_series as
select id, slug, name, source, account, weekday, description, image_url
from series
where kind = 'radio';

create or replace view radio_events as
select
    id, series_id, source, external_id, url, title, published_at, aired_on, duration_s, tags,
    image_url
from events
where kind = 'radio';

create view live_plays as
select s.event_id, t.recording, s.track_id, s.position
from event_songs s
join tracks t on t.id = s.track_id
where not s.tape;

-- Every play of a recording, radio and live, each kind keeping its own measures; `ord`
-- orders the plays within one event either way.
create view plays as
select
    'radio' as kind, event_id, recording, track_id, start_s as ord, start_s, end_s, hits
from radio_plays
union all
select
    'live', event_id, recording, track_id, position::double precision, null::double precision,
    null::double precision, null::integer
from live_plays;

-- Events that count: radio episodes once analysed, concerts once a song of theirs is known.
create view counted_events as
select e.id, e.series_id, e.kind
from events e
where (e.kind = 'radio' and exists (select from analysis_runs r where r.episode_id = e.id))
   or (e.kind = 'concert' and exists (select from live_plays p where p.event_id = e.id));

-- Default privileges only cover objects made by the role that set them up.
grant select on radio_series, radio_events, live_plays, plays, counted_events to audio_scraper_reader;
