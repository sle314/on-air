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

/** One song in one episode of a scope, and how often it aired there. */
export interface EpisodeLink {
  recording: string;
  episode: number;
  plays: number;
}

/** Which episodes of a scope every song aired in, to list behind a count of plays. */
export async function episodeLinks(scope: StatsScope): Promise<EpisodeLink[]> {
  "use cache";
  cacheLoadedData();
  return rows<EpisodeLink>(sql`
    select a.recording, a.episode_id::int as episode, count(*)::int as plays
    from airings a
    join episodes e on e.id = a.episode_id
    where ${inScope(scope)}
    group by a.recording, a.episode_id`);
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

/** `column in (...)` for a list that may be empty, which SQL itself refuses. */
function inList(column: SQL, values: string[]): SQL {
  if (values.length === 0) return sql`false`;
  return sql`${column} in (${sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  )})`;
}

/** A song aired near the chosen ones, and in how many episodes, or how many times. */
export interface SongCount {
  recording: string;
  count: number;
}

/** Other songs aired in at least two of the episodes `recordings` aired in, by how many;
 * one shared episode says nothing, as every song of a long episode would share it. */
export async function airedAlongside(
  scope: StatsScope,
  recordings: string[],
  limit: number,
): Promise<SongCount[]> {
  "use cache";
  cacheLoadedData();
  return rows<SongCount>(sql`
    with aired as (
        select distinct a.episode_id, a.recording
        from airings a
        join episodes e on e.id = a.episode_id
        where ${inScope(scope)}
    )
    select recording, count(*)::int as count
    from aired
    where episode_id in (
        select episode_id from aired where ${inList(sql`recording`, recordings)}
    )
      and not ${inList(sql`recording`, recordings)}
    group by recording
    having count(*) >= 2
    order by count desc, recording
    limit ${limit}`);
}

export interface YearCount {
  year: number;
  count: number;
}

/** How often `recordings` aired in each year of the scope, oldest first. */
export async function airingsByYear(scope: StatsScope, recordings: string[]): Promise<YearCount[]> {
  "use cache";
  cacheLoadedData();
  return rows<YearCount>(sql`
    select extract(year from ${airDate("e")})::int as year, count(*)::int as count
    from airings a
    join episodes e on e.id = a.episode_id
    where ${inScope(scope)} and ${inList(sql`a.recording`, recordings)}
    group by 1
    order by 1`);
}

export interface Neighbours {
  before: SongCount[];
  after: SongCount[];
}

/** The songs aired right before and right after `recording`, most often first. */
export async function neighbours(
  scope: StatsScope,
  recording: string,
  limit: number,
): Promise<Neighbours> {
  "use cache";
  cacheLoadedData();
  const found = await rows<SongCount & { side: "before" | "after" }>(sql`
    with ordered as (
        select
            a.recording,
            lag(a.recording) over running as before,
            lead(a.recording) over running as after
        from airings a
        join episodes e on e.id = a.episode_id
        where ${inScope(scope)}
          and a.episode_id in (select episode_id from airings where recording = ${recording})
        window running as (partition by a.episode_id order by a.start_s)
    )
    select 'before' as side, before as recording, count(*)::int as count
    from ordered where recording = ${recording} and before is not null
    group by before
    union all
    select 'after', after, count(*)::int
    from ordered where recording = ${recording} and after is not null
    group by after
    order by count desc, recording`);
  const side = (name: "before" | "after") =>
    found
      .filter((row) => row.side === name)
      .slice(0, limit)
      .map(({ recording: r, count }) => ({ recording: r, count }));
  return { before: side("before"), after: side("after") };
}
