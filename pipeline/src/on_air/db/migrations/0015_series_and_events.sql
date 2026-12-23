-- Radio shows and live concerts are to share these tables, so they get names that fit both:
-- a series of events, and what recognition detected in them. The tables are renamed only in
-- a later migration: the site still live during a deploy, and an older pipeline checkout,
-- read and write the old names, and a view can't stand in for a table everywhere (grouping
-- by a primary key needs the table). So first the new names, as views over the old tables,
-- for new code to use; single-table views, so inserts, upserts and deletes reach the tables.

create view series as
select id, slug, name, source, account, weekday, description, image_url from shows;

create view events as
select
    id, show_id as series_id, source, external_id, url, title, published_at, aired_on,
    duration_s, tags, image_url
from episodes;

create view detections as
select id, episode_id as event_id, track_id, start_s, end_s, hits from plays;

-- Only radio events so far; concerts will be left out of these, so radio pages read them.
create view radio_events as
select * from events;

create view radio_plays as
select episode_id as event_id, recording, track_id, start_s, end_s, hits from airings;

-- Default privileges only cover objects made by the role that set them up.
grant select on series, events, detections, radio_events, radio_plays to audio_scraper_reader;
