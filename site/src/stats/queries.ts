import { type SQL, sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import {
  ARTIST_COUNTRIES,
  ARTIST_IMAGE,
  airDate,
  COUNTRIES,
  creditedArtists,
  FIRST_RELEASED,
  SONG_COLUMNS,
  type SongSummary,
} from "@/db/sql";
import { type EpisodeSummary, SUMMARY_COLUMNS, WITH_RUN } from "@/episode/queries";

export interface ShowSong extends SongSummary {
  recording: string;
  /** ISO codes of the countries it comes from, former states such as "YU" last. */
  countries: string[];
  plays: number;
  episodes: number;
  firstAired: string;
  lastAired: string;
  /** The earliest known release: "1985", "1985-05" or "1985-05-12". */
  firstReleased: string | null;
  genre: string | null;
  label: string | null;
}

export interface ShowArtist {
  id: number;
  name: string;
  nameKey: string;
  slug: string;
  /** ISO codes of the countries it belongs to, former states such as "YU" last. */
  countries: string[];
  plays: number;
  songs: number;
  lastAired: string;
  imageUrl: string | null;
}

/** Which episodes stats count: any mix of one show, an air date range and picked episodes. */
export interface StatsScope {
  show?: number;
  /** First and last air day counted, as "2026-01-31". */
  from?: string;
  to?: string;
  episodes?: number[];
}

function inScope({ show, from, to, episodes }: StatsScope): SQL {
  const conditions = [
    show === undefined ? undefined : sql`e.show_id = ${show}`,
    from === undefined ? undefined : sql`${airDate("e")} >= ${from}::date`,
    to === undefined ? undefined : sql`${airDate("e")} <= ${to}::date`,
    episodes === undefined
      ? undefined
      : // Id 0 never exists; it keeps the list valid SQL when nothing is picked.
        sql`e.id in (${sql.join(
          [0, ...episodes].map((id) => sql`${id}`),
          sql`, `,
        )})`,
  ].filter((condition) => condition !== undefined);
  return conditions.length > 0 ? sql.join(conditions, sql` and `) : sql`true`;
}

// Every row of a scope at once, cached per scope, so sorting, filtering and paging never
// query again.

/** Every song aired in a scope, with its plays, episodes and last airing there. */
export async function songStats(scope: StatsScope): Promise<ShowSong[]> {
  "use cache";
  cacheLoadedData();
  return rows<ShowSong>(sql`
    select
        r.recording,
        ${SONG_COLUMNS},
        ${COUNTRIES},
        ${FIRST_RELEASED},
        display.genre,
        display.label,
        count(*)::int as plays,
        count(distinct a.episode_id)::int as episodes,
        min(${airDate("e")})::text as "firstAired",
        max(${airDate("e")})::text as "lastAired"
    from airings a
    join episodes e on e.id = a.episode_id
    join recordings r on r.recording = a.recording
    join tracks display on display.id = r.track_id
    where ${inScope(scope)}
    group by r.recording, r.track_id, r.title, r.artist, r.cover_url, display.id`);
}

/** Every artist credited in a scope, with their plays, songs and last airing there. */
export async function artistStats(scope: StatsScope): Promise<ShowArtist[]> {
  "use cache";
  cacheLoadedData();
  return rows<ShowArtist>(sql`
    with ${creditedArtists}
    select
        ar.id::int, ar.name, ar.name_key as "nameKey", ar.slug, ${ARTIST_COUNTRIES}, ${ARTIST_IMAGE},
        count(*)::int as plays,
        count(distinct a.recording)::int as songs,
        max(${airDate("e")})::text as "lastAired"
    from airings a
    join episodes e on e.id = a.episode_id
    join credited c on c.recording = a.recording
    join artists ar on ar.id = c.artist_id
    where ${inScope(scope)}
    group by ar.id`);
}

export interface ScopeEpisode extends EpisodeSummary {
  showName: string | null;
}

/** The analysed episodes in a scope, newest first: what its stats count. */
export async function scopeEpisodes(scope: StatsScope): Promise<ScopeEpisode[]> {
  "use cache";
  cacheLoadedData();
  return rows<ScopeEpisode>(sql`
    select ${SUMMARY_COLUMNS}, s.name as "showName"
    ${WITH_RUN}
    left join shows s on s.id = e.show_id
    where r.episode_id is not null and ${inScope(scope)}
    order by "airDate" desc, e.id desc`);
}

/** Two songs aired in the same episodes, and in how many. */
export interface SongPair {
  first: string;
  second: string;
  episodes: number;
}

/** Pairs of songs aired together in more than one episode of a scope, most often first. */
export async function playedTogether(scope: StatsScope, limit: number): Promise<SongPair[]> {
  "use cache";
  cacheLoadedData();
  return rows<SongPair>(sql`
    with aired as (
        select distinct a.episode_id, a.recording
        from airings a
        join episodes e on e.id = a.episode_id
        where ${inScope(scope)}
    )
    select x.recording as first, y.recording as second, count(*)::int as episodes
    from aired x
    join aired y on y.episode_id = x.episode_id and y.recording > x.recording
    group by x.recording, y.recording
    having count(*) > 1
    order by episodes desc, first, second
    limit ${limit}`);
}
