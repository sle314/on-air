-- Validated by the next load, which first fills any row still missing the keys: they need
-- the pipeline's text folding, which SQL can't reproduce.
alter table tracks add constraint tracks_keys_set
    check (recording is not null and song_key is not null) not valid;
