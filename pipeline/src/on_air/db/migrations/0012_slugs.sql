-- Readable page addresses made from names, unique, set by load: it knows how names fold.
alter table artists add column slug text unique;

create table recording_slugs (
    recording text primary key,
    slug text not null unique
);
