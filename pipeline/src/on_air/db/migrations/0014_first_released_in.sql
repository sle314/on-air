-- From MusicBrainz, filled by load: the state (ISO 3166 code, "YU" or "XC" included) the
-- track's first release came out in, when MusicBrainz is sure of one.
alter table tracks add column first_released_in text;
