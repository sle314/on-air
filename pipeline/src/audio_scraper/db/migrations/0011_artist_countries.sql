-- Every country an artist belongs to: its state today, and a former one (Yugoslavia,
-- Czechoslovakia) when it began or released songs while its state was part of it. Filled
-- by load, which knows the rules.
create table artist_countries (
    artist_id bigint not null references artists (id) on delete cascade,
    country text not null,
    former boolean not null,
    primary key (artist_id, country)
);
