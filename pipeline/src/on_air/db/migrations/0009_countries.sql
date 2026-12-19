-- From MusicBrainz, filled by load: each artist's state today, each track's first release
-- date (a year, year-month or full date), and the countries of each recording, which add a
-- former state (e.g. Yugoslavia) when the song came out while its artists' state was in it.
alter table artists add column country text;
alter table tracks add column first_released text;

create table recording_countries (
    recording text not null,
    country text not null,
    former boolean not null,
    primary key (recording, country)
);
create index recording_countries_country on recording_countries (country);
