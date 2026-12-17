import { type SQL, sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import { ARTIST_IMAGE, creditedArtists, SONG_COLUMNS, type SongSummary } from "@/db/sql";
import type { CountryFilter } from "@/list/table";

export interface SongMatch extends SongSummary {
  plays: number;
}

export interface ArtistMatch {
  id: number;
  name: string;
  nameKey: string;
  slug: string;
  plays: number;
  songs: number;
  imageUrl: string | null;
}

/** The first matches, most played first, and how many there are in all. */
export interface Matches<T> {
  rows: T[];
  total: number;
}

const LIMIT = 20;
const ANY_COUNTRY: CountryFilter = { countries: [], except: false };

const songMatches = (key: string) => sql`exists (
    select from tracks copy
    where copy.recording = r.recording
      and strpos(replace(copy.song_key, '|', ' '), ${key}) > 0
)`;

/** Kept by the filter, given whether a row comes from any of its countries; a row from no
 * known country is kept when countries are left out. Filtered here, before the limit, so the
 * first matches are the first of those kept. */
function keptBy(filter: CountryFilter, comesFrom: (codes: SQL) => SQL): SQL {
  if (filter.countries.length === 0) return sql`true`;
  const codes = sql.join(
    filter.countries.map((code) => sql`${code}`),
    sql`, `,
  );
  return filter.except ? sql`not coalesce(${comesFrom(codes)}, false)` : comesFrom(codes);
}

// Any visitor can send a new query, so results are kept only briefly.

/** Songs whose folded "artist title" contains the folded query, most played first; any copy's
 * spelling counts, so a song is found under every name it was recognised as. */
export async function searchSongs(
  key: string,
  filter: CountryFilter = ANY_COUNTRY,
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
            (codes) => sql`exists (
                select from recording_countries rc
                where rc.recording = r.recording and rc.country in (${codes})
            )`,
          )}
    ),
    matched as (
        select a.recording, count(*)::int as plays, count(*) over ()::int as total
        from airings a
        where a.recording = any(array(select recording from candidates))
        group by a.recording
    ),
    shown as (
        select m.*, r.track_id, r.title, r.artist
        from matched m join recordings r on r.recording = m.recording
        order by m.plays desc, r.title, r.artist, r.track_id
        limit ${LIMIT}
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
): Promise<Matches<ArtistMatch>> {
  "use cache";
  cacheLoadedData("minutes");
  const found = await rows<ArtistMatch & { total: number }>(sql`
    with ${creditedArtists},
    candidates as (
        select c.recording, c.artist_id
        from credited c
        join artists ar on ar.id = c.artist_id
        where strpos(ar.name_key, ${key}) > 0
          and ${keptBy(
            filter,
            (codes) => sql`exists (
                select from artist_countries ac
                where ac.artist_id = ar.id and ac.country in (${codes})
            )`,
          )}
    )
    select
        ar.id::int, ar.name, ar.name_key as "nameKey", ar.slug, ${ARTIST_IMAGE}, count(*)::int as plays,
        count(distinct a.recording)::int as songs, count(*) over ()::int as total
    from airings a
    join candidates c on c.recording = a.recording
    join artists ar on ar.id = c.artist_id
    -- Restricts the view before the join, which alone would build every airing.
    where a.recording = any(array(select recording from candidates))
    group by ar.id
    order by plays desc, ar.name, ar.id
    limit ${LIMIT}`);
  return matches(found);
}

/** The countries any matching song or artist comes from, to offer in the filter. */
export async function searchCountries(key: string): Promise<string[]> {
  "use cache";
  cacheLoadedData("minutes");
  const found = await rows<{ country: string }>(sql`
    with ${creditedArtists}
    select rc.country from recording_countries rc
    join recordings r on r.recording = rc.recording
    where ${songMatches(key)} and exists (select from airings a where a.recording = r.recording)
    union
    select ac.country from artist_countries ac
    join artists ar on ar.id = ac.artist_id
    where strpos(ar.name_key, ${key}) > 0
      and exists (select from credited c where c.artist_id = ar.id)`);
  return found.map((row) => row.country);
}

function matches<T>(found: (T & { total: number })[]): Matches<T> {
  return {
    rows: found.map(({ total: _, ...row }) => row as T),
    total: found[0]?.total ?? 0,
  };
}
