import { sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import { airDate } from "./sql";

export interface EpisodeSummary {
  id: number;
  title: string;
  airDate: string;
  imageUrl: string | null;
  durationS: number;
  analysed: boolean;
  incomplete: boolean;
}

const SUMMARY_COLUMNS = sql`
    e.id::int, e.title, ${airDate("e")}::text as "airDate", e.image_url as "imageUrl",
    e.duration_s as "durationS",
    r.episode_id is not null as analysed,
    coalesce(r.failed > 0, false) as incomplete`;

const WITH_RUN = sql`from episodes e left join analysis_runs r on r.episode_id = e.id`;

const EPISODE_SUMMARY = sql`select ${SUMMARY_COLUMNS} ${WITH_RUN}`;

/** A show's newest episodes; a null limit lists them all. */
export async function latestEpisodes(
  showId: number,
  limit: number | null = 8,
): Promise<EpisodeSummary[]> {
  "use cache";
  cacheLoadedData();
  return rows<EpisodeSummary>(sql`
    ${EPISODE_SUMMARY}
    where e.show_id = ${showId}
    order by "airDate" desc, e.id desc
    limit ${limit}`);
}

export interface Episode extends EpisodeSummary {
  url: string;
  clips: number | null;
  failed: number | null;
  showSlug: string | null;
  showName: string | null;
}

export async function getEpisode(id: number): Promise<Episode | undefined> {
  "use cache";
  cacheLoadedData();
  const [episode] = await rows<Episode>(sql`
    select ${SUMMARY_COLUMNS}, e.url, r.clips, r.failed, s.slug as "showSlug", s.name as "showName"
    ${WITH_RUN}
    left join shows s on s.id = e.show_id
    where e.id = ${id}`);
  return episode;
}

export interface TracklistEntry {
  startS: number;
  trackId: number;
  title: string;
  artist: string;
  songKey: string;
  coverUrl: string | null;
}

/** An episode's songs in the order they aired, each airing once. */
export async function tracklist(episodeId: number): Promise<TracklistEntry[]> {
  "use cache";
  cacheLoadedData();
  return rows<TracklistEntry>(sql`
    select
        a.start_s as "startS", r.track_id::int as "trackId", r.title, r.artist,
        t.song_key as "songKey", r.cover_url as "coverUrl"
    from airings a
    join recordings r on r.recording = a.recording
    join tracks t on t.id = r.track_id
    where a.episode_id = ${episodeId}
    order by a.start_s, r.track_id`);
}
