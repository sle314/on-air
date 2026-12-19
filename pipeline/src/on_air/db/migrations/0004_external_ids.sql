-- Ids other services give a song or an artist live beside it, so the song itself stays
-- the same whichever service recognised it.
create table track_external_ids (
    track_id bigint not null references tracks (id) on delete cascade,
    provider text not null,
    kind text not null,
    external_id text not null,
    primary key (track_id, provider, kind)
);
create index track_external_ids_lookup on track_external_ids (provider, kind, external_id);

insert into track_external_ids (track_id, provider, kind, external_id)
select id, 'apple_music', 'track', apple_track_id from tracks where apple_track_id is not null
union all
select id, 'apple_music', 'album', apple_album_id from tracks where apple_album_id is not null;

alter table tracks
    drop column apple_track_id,
    drop column apple_album_id,
    drop column apple_artist_id;

create table artist_external_ids (
    artist_id bigint not null references artists (id) on delete cascade,
    provider text not null,
    external_id text not null,
    primary key (artist_id, provider),
    unique (provider, external_id)
);

insert into artist_external_ids (artist_id, provider, external_id)
select id, 'apple_music', apple_id from artists where apple_id is not null;

alter table artists drop column apple_id;
