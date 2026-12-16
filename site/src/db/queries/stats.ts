import { type SQL, sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import { type EpisodeSummary, SUMMARY_COLUMNS, WITH_RUN } from "./episodes";
import {
  ARTIST_COUNTRIES,
  ARTIST_IMAGE,
  airDate,
  COUNTRIES,
  creditedArtists,
  SONG_COLUMNS,
  type SongSummary,
} from "./sql";

export interface ShowSong extends SongSummary {
  /** ISO codes of the countries it comes from, former states such as "YU" last. */
  countries: string[];
  plays: number;
  episodes: number;
  lastAired: string;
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
        ${SONG_COLUMNS},
        ${COUNTRIES},
        count(*)::int as plays,
        count(distinct a.episode_id)::int as episodes,
        max(${airDate("e")})::text as "lastAired"
    from airings a
    join episodes e on e.id = a.episode_id
    join recordings r on r.recording = a.recording
    join tracks display on display.id = r.track_id
    where ${inScope(scope)}
    group by r.recording, r.track_id, r.title, r.artist, display.song_key, r.cover_url`);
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
