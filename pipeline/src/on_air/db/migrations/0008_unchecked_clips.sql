-- Where in the audio each clip that couldn't be checked starts, so they can be listed and
-- retried. Runs loaded before this keep an empty list until they are analysed again.
alter table analysis_runs add column failed_at double precision[] not null default '{}';
