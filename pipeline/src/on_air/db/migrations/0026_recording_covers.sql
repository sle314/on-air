-- The front cover of a recording's single, else of the studio album or EP it first came out
-- on, set by every load; the site shows it before the scan's cover, which is often a
-- compilation's.
create table recording_covers (
    recording text primary key,
    url text not null,
    page_url text not null,
    source text not null
);
