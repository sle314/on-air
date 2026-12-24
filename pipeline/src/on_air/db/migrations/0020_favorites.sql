-- The songs, artists, shows and episodes signed-in visitors keep. As with concert marks, the
-- site writes these as the marker login and its read-only login can't read them.
create table favorites (
    -- A keyed hash of the visitor's sign-in id, as in concert_marks.
    person text not null,
    kind text not null check (kind in ('song', 'artist', 'show', 'episode')),
    -- What a load keeps: a song's or artist's slug (never moved by a rename or given to another;
    -- on a merge it goes to the survivor only if that has none), a show's slug (its key), or an
    -- episode's "source:external_id".
    ref text not null,
    favorited_at timestamptz not null default now(),
    primary key (person, kind, ref)
);
revoke select on favorites from audio_scraper_reader;
grant select, insert, delete on favorites to audio_scraper_marker;
-- Only what tells that a favorite names something on the site.
grant select (slug) on recording_slugs to audio_scraper_marker;
grant select (slug) on artists to audio_scraper_marker;
grant select (slug, kind) on series to audio_scraper_marker;

-- So an episode's ref splits back into its source and id at the first ':'.
alter table events add constraint events_source_has_no_colon check (position(':' in source) = 0);
