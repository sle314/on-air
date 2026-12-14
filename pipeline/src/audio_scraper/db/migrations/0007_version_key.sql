-- Every load sets it: it needs the pipeline's text folding, which SQL can't reproduce.
alter table tracks add column version_key text;

create index tracks_version_key on tracks (version_key);
