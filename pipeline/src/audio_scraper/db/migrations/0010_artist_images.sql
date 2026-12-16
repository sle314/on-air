-- A photo of an artist from an outside service, with what crediting it takes.
create table artist_images (
    artist_id bigint primary key references artists (id) on delete cascade,
    url text not null,
    page_url text not null,
    source text not null,
    author text,
    licence text,
    licence_url text
);
