import { sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import { airDate, inList, SONG_COLUMNS, type SongSummary } from "@/db/sql";

export interface EpisodeSummary {
  id: number;
  title: string;
  airDate: string;
  imageUrl: string | null;
  durationS: number;
  analysed: boolean;
  incomplete: boolean;
  url: string;
}

export const SUMMARY_COLUMNS = sql`
    e.id::int, e.title, ${airDate("e")}::text as "airDate", e.image_url as "imageUrl",
    e.duration_s as "durationS", e.url,
    r.episode_id is not null as analysed,
    coalesce(r.failed > 0, false) as incomplete`;

export const WITH_RUN = sql`from radio_events e left join analysis_runs r on r.episode_id = e.id`;

/** The show of the episode `e`, null for one outside any show. */
export interface EpisodeShow {
  showSlug: string | null;
  showName: string | null;
}

export interface EpisodeWithShow extends EpisodeSummary, EpisodeShow {}

/** Joins the radio show of the episode `e` as `s`, for `SHOW_COLUMNS`. */
export const WITH_SHOW = sql`left join radio_series s on s.id = e.series_id`;

export const SHOW_COLUMNS = sql`s.slug as "showSlug", s.name as "showName"`;

const EPISODE_SUMMARY = sql`select ${SUMMARY_COLUMNS} ${WITH_RUN}`;

/** Every episode of a show, cached per show so ordering and paging never query again. */
export async function showEpisodeList(showId: number): Promise<EpisodeSummary[]> {
  "use cache";
  cacheLoadedData();
  return rows<EpisodeSummary>(sql`${EPISODE_SUMMARY} where e.series_id = ${showId}`);
}

/** Every episode's id and air date, which make up its page address. */
export async function episodeAddresses(): Promise<{ id: number; airDate: string }[]> {
  "use cache";
  cacheLoadedData();
  return rows<{ id: number; airDate: string }>(sql`
    select e.id::int, ${airDate("e")}::text as "airDate" from radio_events e`);
}

/** The addresses of the `limit` newest episodes. */
export async function newestEpisodeAddresses(
  limit: number,
): Promise<{ id: number; airDate: string }[]> {
  "use cache";
  cacheLoadedData();
  return rows<{ id: number; airDate: string }>(sql`
    select e.id::int, ${airDate("e")}::text as "airDate" from radio_events e
    order by ${airDate("e")} desc, e.id desc
    limit ${limit}`);
}

/** The `limit` newest analysed episodes, guest mixes included, with their shows. */
export async function latestEpisodes(limit: number): Promise<EpisodeWithShow[]> {
  "use cache";
  cacheLoadedData();
  return rows<EpisodeWithShow>(sql`
    select ${SUMMARY_COLUMNS}, ${SHOW_COLUMNS}
    ${WITH_RUN}
    ${WITH_SHOW}
    where r.episode_id is not null
    order by ${airDate("e")} desc, e.id desc
    limit ${limit}`);
}

export interface Episode extends EpisodeWithShow {
  clips: number | null;
  failed: number | null;
}

export async function getEpisode(id: number): Promise<Episode | undefined> {
  "use cache";
  cacheLoadedData();
  const [episode] = await rows<Episode>(sql`
    select ${SUMMARY_COLUMNS}, r.clips, r.failed, ${SHOW_COLUMNS}
    ${WITH_RUN}
    ${WITH_SHOW}
    where e.id = ${id}`);
  return episode;
}

/** The episodes with these ids, with their shows, in no order. Not cached: each visitor asks
 * for their own few. */
export async function episodesByIds(ids: readonly number[]): Promise<EpisodeWithShow[]> {
  return rows<EpisodeWithShow>(sql`
    select ${SUMMARY_COLUMNS}, ${SHOW_COLUMNS}
    ${WITH_RUN}
    ${WITH_SHOW}
    where ${inList(sql`e.id`, ids)}`);
}

export interface IncompleteEpisode extends EpisodeWithShow {
  failed: number;
  /** Where each clip that couldn't be checked starts; empty for runs that didn't record it. */
  failedAt: number[];
}

/** Every analysed episode with clips that couldn't be checked, newest first. */
export async function incompleteEpisodes(): Promise<IncompleteEpisode[]> {
  "use cache";
  cacheLoadedData();
  return rows<IncompleteEpisode>(sql`
    select ${SUMMARY_COLUMNS}, ${SHOW_COLUMNS}, r.failed,
           array(select unnest(r.failed_at) order by 1) as "failedAt"
    ${WITH_RUN}
    ${WITH_SHOW}
    where r.failed > 0
    order by "airDate" desc, e.id`);
}

export interface TracklistEntry extends SongSummary {
  startS: number;
}

/** An episode's songs in the order they aired, each airing once. */
export async function tracklist(episodeId: number): Promise<TracklistEntry[]> {
  "use cache";
  cacheLoadedData();
  return rows<TracklistEntry>(sql`
    select a.start_s as "startS", ${SONG_COLUMNS}
    from radio_plays a
    join recordings r on r.recording = a.recording
    join tracks display on display.id = r.track_id
    where a.event_id = ${episodeId}
    order by a.start_s, r.track_id`);
}
