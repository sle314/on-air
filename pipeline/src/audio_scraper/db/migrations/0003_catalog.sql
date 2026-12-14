alter table shows add column description text, add column image_url text;
alter table episodes add column image_url text;

-- Set by every load: the recording a track is a copy of, and its folded artist and title.
alter table tracks add column recording text, add column song_key text;
create index tracks_recording on tracks (recording);

create table artists (
    id bigint generated always as identity primary key,
    key text not null unique,
    name text not null,
    name_key text not null,
    apple_id text unique
);
create index artists_name_key on artists (name_key);

create table track_artists (
    track_id bigint not null references tracks (id) on delete cascade,
    artist_id bigint not null references artists (id) on delete cascade,
    position smallint not null,
    primary key (track_id, artist_id)
);
create index track_artists_artist on track_artists (artist_id);

-- One row per recording, shown with the copy that has cover art.
create view recordings as
select distinct on (recording)
    recording, id as track_id, title, artist, album, cover_url, preview_url
from tracks
where recording is not null
order by recording, cover_url is null, id;

-- Roles are shared by every database on the server, so another may have made it already.
do $$
begin
    create role audio_scraper_reader nologin;
exception when duplicate_object or unique_violation then null;
end
$$;
grant usage on schema public to audio_scraper_reader;
grant select on all tables in schema public to audio_scraper_reader;
alter default privileges in schema public grant select on tables to audio_scraper_reader;
