-- Slugs of artists and songs that are gone, never given to another, so an old address can't
-- open someone else. `was` is the artist key or recording that held it, which may come back.
create table retired_slugs (
    kind text not null check (kind in ('artist', 'song')),
    slug text not null,
    was text not null,
    primary key (kind, slug)
);

create function retire_artist_slugs() returns trigger language plpgsql as $$
begin
    insert into retired_slugs (kind, slug, was)
    select 'artist', slug, key from gone where slug is not null
    on conflict (kind, slug) do update set was = excluded.was;
    return null;
end
$$;

create trigger artists_retire_slugs after delete on artists
referencing old table as gone for each statement execute function retire_artist_slugs();

create function retire_song_slugs() returns trigger language plpgsql as $$
begin
    insert into retired_slugs (kind, slug, was)
    select 'song', slug, recording from gone
    on conflict (kind, slug) do update set was = excluded.was;
    return null;
end
$$;

create trigger recording_slugs_retire after delete on recording_slugs
referencing old table as gone for each statement execute function retire_song_slugs();
