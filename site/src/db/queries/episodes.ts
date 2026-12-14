import { sql } from "drizzle-orm";
import { cacheLife } from "next/cache";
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

export const EPISODE_SUMMARY = sql`
select
    e.id::int, e.title, ${airDate("e")}::text as "airDate", e.image_url as "imageUrl",
    e.duration_s as "durationS",
    r.episode_id is not null as analysed,
    coalesce(r.failed > 0, false) as incomplete
from episodes e
left join analysis_runs r on r.episode_id = e.id`;

export async function latestEpisodes(showId: number, limit = 8): Promise<EpisodeSummary[]> {
  "use cache";
  cacheLife("hours");
  return rows<EpisodeSummary>(sql`
    ${EPISODE_SUMMARY}
    where e.show_id = ${showId}
    order by "airDate" desc, e.id desc
    limit ${limit}`);
}
