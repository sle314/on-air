import { sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import { airDate } from "@/db/sql";

export interface ShowSummary {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  listed: number;
  analysed: number;
  incomplete: number;
}

const SUMMARY = sql`
select
    s.id::int, s.slug, s.name, s.description,
    coalesce(s.image_url, (
        select e.image_url from episodes e
        where e.show_id = s.id and e.image_url is not null
        order by ${airDate("e")} desc limit 1
    )) as "imageUrl",
    (select count(*)::int from episodes e where e.show_id = s.id) as listed,
    (select count(*)::int from episodes e join analysis_runs r on r.episode_id = e.id
        where e.show_id = s.id) as analysed,
    (select count(*)::int from episodes e join analysis_runs r on r.episode_id = e.id
        where e.show_id = s.id and r.failed > 0) as incomplete
from shows s`;

export async function listShows(): Promise<ShowSummary[]> {
  "use cache";
  cacheLoadedData();
  return rows<ShowSummary>(sql`${SUMMARY} order by s.name`);
}

export async function getShow(slug: string): Promise<ShowSummary | undefined> {
  "use cache";
  cacheLoadedData();
  const [show] = await rows<ShowSummary>(sql`${SUMMARY} where s.slug = ${slug}`);
  return show;
}

export async function getShowById(id: number): Promise<ShowSummary | undefined> {
  "use cache";
  cacheLoadedData();
  const [show] = await rows<ShowSummary>(sql`${SUMMARY} where s.id = ${id}`);
  return show;
}

/** Every show's route params, for pages built ahead. The build refuses an empty list, so a
 * database not loaded yet gets one slug that renders "not found". */
export async function showParams(): Promise<{ slug: string }[]> {
  const shows = await listShows();
  return shows.length > 0 ? shows.map((show) => ({ slug: show.slug })) : [{ slug: "none" }];
}
