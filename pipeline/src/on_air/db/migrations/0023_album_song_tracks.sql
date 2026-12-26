-- The songs played at the band's concerts that are each album song, found by load, which
-- folds titles as the pipeline does and splits medleys. album_songs.title_key, which the site
-- matched by before, stays until no live site reads it.
create table album_song_tracks (
    album_id bigint not null,
    ord int not null,
    track_id bigint not null references tracks (id) on delete cascade,
    primary key (album_id, ord, track_id),
    foreign key (album_id, ord) references album_songs (album_id, ord) on delete cascade
);

-- EPs beside albums: bands play their songs live, and they are on no album.
alter table albums add column kind text not null default 'album' check (kind in ('album', 'ep'));
