-- A band's studio albums and their songs as first released, from data/albums. A song is
-- matched to the songs played at the band's concerts by title_key, the title part of the
-- version_key tracks carry, so it matches however its version was spelled, a cover too.
create table albums (
    id bigint generated always as identity primary key,
    series_id bigint not null references series (id) on delete cascade,
    source_id text not null,
    title text not null,
    -- As precise as known: "2017", "2017-08" or "2017-08-25".
    released text,
    ord int not null,
    unique (series_id, source_id)
);

create table album_songs (
    album_id bigint not null references albums (id) on delete cascade,
    ord int not null,
    title text not null,
    -- NULL when the title folds to nothing, so it matches no recording.
    title_key text,
    primary key (album_id, ord)
);

