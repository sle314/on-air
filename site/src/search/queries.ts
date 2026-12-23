import { type SQL, sql } from "drizzle-orm";
import { ANY_COUNTRY, type CountryFilter } from "@/countries/filter";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import {
  ARTIST_IMAGE,
  type ArtistSummary,
  creditedArtists,
  inList,
  SONG_COLUMNS,
  type SongSummary,
} from "@/db/sql";

export interface SongMatch extends SongSummary {
  plays: number;
}

/** The first matches, most played first, and how many there are in all. */
export interface Matches<T> {
  rows: T[];
  total: number;
}

const LIMIT = 20;

export const songMatches = (key: string) => sql`exists (
    select from tracks copy
    where copy.recording = r.recording
      and strpos(replace(copy.song_key, '|', ' '), ${key}) > 0
)`;

export const artistMatches = (key: string) => sql`strpos(ar.name_key, ${key}) > 0`;

/** Kept by the filter, given whether a row comes from any of its countries; a row from no
 * known country is kept when countries are left out. Filtered here, before the limit, so the
 * first matches are the first of those kept. */
function keptBy(filter: CountryFilter, comesFrom: (countries: string[]) => SQL): SQL {
  if (filter.countries.length === 0) return sql`true`;
  const kept = comesFrom(filter.countries);
  return filter.except ? sql`not coalesce(${kept}, false)` : kept;
}

// Any visitor can send a new query, so results are kept only briefly.

/** Songs whose folded "artist title" contains the folded query, most played first; any copy's
 * spelling counts, so a song is found under every name it was recognised as. */
export async function searchSongs(
  key: string,
  filter: CountryFilter = ANY_COUNTRY,
  limit = LIMIT,
): Promise<Matches<SongMatch>> {
  "use cache";
  cacheLoadedData("minutes");
  const found = await rows<SongMatch & { total: number }>(sql`
    with candidates as (
        select r.recording
        from recordings r
        where ${songMatches(key)}
          and ${keptBy(
            filter,
            (countries) => sql`exists (
                select from recording_countries rc
                where rc.recording = r.recording and ${inList(sql`rc.country`, countries)}
            )`,
          )}
    ),
    matched as (
        select a.recording, count(*)::int as plays, count(*) over ()::int as total
        from radio_plays a
        where a.recording = any(array(select recording from candidates))
        group by a.recording
    ),
    shown as (
        select m.*, r.track_id, r.title, r.artist
        from matched m join recordings r on r.recording = m.recording
        order by m.plays desc, r.title, r.artist, r.track_id
        limit ${limit}
    )
    select ${SONG_COLUMNS}, shown.plays, shown.total
    from shown
    join recordings r on r.recording = shown.recording
    join tracks display on display.id = r.track_id
    order by shown.plays desc, r.title, r.artist, r.track_id`);
  return matches(found);
}

/** Credited artists whose folded name contains the folded query, most played first. */
export async function searchArtists(
  key: string,
  filter: CountryFilter = ANY_COUNTRY,
  limit = LIMIT,
): Promise<Matches<ArtistSummary>> {
  "use cache";
  cacheLoadedData("minutes");
  const found = await rows<ArtistSummary & { total: number }>(sql`
    with ${creditedArtists},
    candidates as (
        select c.recording, c.artist_id
        from credited c
        join artists ar on ar.id = c.artist_id
        where ${artistMatches(key)}
          and ${keptBy(
            filter,
            (countries) => sql`exists (
                select from artist_countries ac
                where ac.artist_id = ar.id and ${inList(sql`ac.country`, countries)}
            )`,
          )}
    )
    select
        ar.id::int, ar.name, ar.name_key as "nameKey", ar.slug, ${ARTIST_IMAGE}, count(*)::int as plays,
        count(distinct a.recording)::int as songs, count(*) over ()::int as total
    from radio_plays a
    join candidates c on c.recording = a.recording
    join artists ar on ar.id = c.artist_id
    where a.recording = any(array(select recording from candidates))
    group by ar.id
    order by plays desc, ar.name, ar.id
    limit ${limit}`);
  return matches(found);
}

/** The countries any matching song or artist comes from, to offer in the filter. */
export async function searchCountries(key: string): Promise<string[]> {
  "use cache";
  cacheLoadedData("minutes");
  const found = await rows<{ country: string }>(sql`
    with ${creditedArtists},
    matched as (select r.recording from recordings r where ${songMatches(key)}),
    candidates as (
        select c.recording, c.artist_id
        from credited c
        join artists ar on ar.id = c.artist_id
        where ${artistMatches(key)}
    ),
    -- The radio_plays view is asked once for every matching artist's songs, not once per artist.
    aired as (
        select distinct a.recording from radio_plays a
        where a.recording = any(array(select recording from candidates))
    )
    select rc.country from recording_countries rc
    where rc.recording = any(array(
        select a.recording from radio_plays a
        where a.recording = any(array(select recording from matched))
    ))
    union
    select ac.country from artist_countries ac
    where ac.artist_id in (
        select c.artist_id from candidates c join aired using (recording)
    )`);
  return found.map((row) => row.country);
}

function matches<T>(found: (T & { total: number })[]): Matches<T> {
  return {
    rows: found.map(({ total: _, ...row }) => row as T),
    total: found[0]?.total ?? 0,
  };
}
