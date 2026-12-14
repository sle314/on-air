create table shows (
    id bigint generated always as identity primary key,
    slug text not null unique,
    name text not null,
    source text not null,
    account text not null,
    weekday smallint check (weekday between 0 and 6)
);

create table episodes (
    id bigint generated always as identity primary key,
    show_id bigint references shows (id) on delete set null,
    source text not null,
    external_id text not null,
    url text not null,
    title text not null,
    published_at timestamptz not null,
    aired_on date,
    duration_s double precision not null,
    tags text[] not null default '{}',
    unique (source, external_id)
);
create index episodes_show_aired on episodes (show_id, aired_on);

create table tracks (
    id bigint generated always as identity primary key,
    key text not null unique,
    title text not null,
    artist text not null,
    isrc text,
    album text,
    label text,
    released text,
    url text,
    genre text,
    cover_url text,
    preview_url text,
    apple_track_id text,
    apple_album_id text,
    apple_artist_id text
);
create index tracks_apple_artist on tracks (apple_artist_id);

create table plays (
    id bigint generated always as identity primary key,
    episode_id bigint not null references episodes (id) on delete cascade,
    track_id bigint not null references tracks (id),
    start_s double precision not null,
    end_s double precision not null check (end_s >= start_s),
    hits integer not null check (hits > 0)
);
create index plays_episode_start on plays (episode_id, start_s);
create index plays_track on plays (track_id);

create table analysis_runs (
    episode_id bigint primary key references episodes (id) on delete cascade,
    params jsonb not null,
    clips integer not null,
    failed integer not null,
    recall double precision,
    precision double precision,
    loaded_at timestamptz not null default now()
);
