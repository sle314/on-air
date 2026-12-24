-- The concerts signed-in visitors say they went to. The site writes these, as a login that
-- may touch nothing else; the pipeline never does, and the site's read-only login can't
-- read them. Keyed by the concert's source id, not events.id, so a load that rebuilds a
-- concert keeps its marks, and one taken off the site and put back gets them back.
create table concert_marks (
    -- A keyed hash of the visitor's sign-in id: no email, name or provider id is kept.
    person text not null,
    source text not null,
    external_id text not null,
    marked_at timestamptz not null default now(),
    primary key (person, source, external_id)
);
revoke select on concert_marks from audio_scraper_reader;

-- On a hosted database migrations run as a login that can't make roles, so the site's
-- `db:marker` script makes this one first; roles are also shared by every local database.
do $$
begin
    if not exists (select from pg_roles where rolname = 'audio_scraper_marker') then
        create role audio_scraper_marker nologin;
    end if;
exception when duplicate_object or unique_violation then null;
end
$$;
grant usage on schema public to audio_scraper_marker;
grant select, insert, delete on concert_marks to audio_scraper_marker;
-- To mark only a concert that is on the site, in the same statement.
grant select on events to audio_scraper_marker;
