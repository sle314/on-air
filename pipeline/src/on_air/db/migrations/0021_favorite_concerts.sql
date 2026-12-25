-- Concerts can be favorites too, kept as an episode is: by "source:external_id".
alter table favorites drop constraint favorites_kind_check;
alter table favorites add constraint favorites_kind_check
    check (kind in ('song', 'artist', 'show', 'episode', 'concert'));
