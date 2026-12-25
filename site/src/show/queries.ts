import { sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import { airDate, inList } from "@/db/sql";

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

export interface ShowWithLastAired extends ShowSummary {
  lastAired: string | null;
}

const SUMMARY_COLUMNS = sql`
    s.id::int, s.slug, s.name, s.description,
    coalesce(s.image_url, (
        select e.image_url from radio_events e
        where e.series_id = s.id and e.image_url is not null
        order by ${airDate("e")} desc limit 1
    )) as "imageUrl",
    (select count(*)::int from radio_events e where e.series_id = s.id) as listed,
    (select count(*)::int from radio_events e join analysis_runs r on r.episode_id = e.id
        where e.series_id = s.id) as analysed,
    (select count(*)::int from radio_events e join analysis_runs r on r.episode_id = e.id
        where e.series_id = s.id and r.failed > 0) as incomplete`;

const SUMMARY = sql`select ${SUMMARY_COLUMNS} from radio_series s`;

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

/** The shows with these addresses, in no order, each with its latest episode's date. Not
 * cached: each visitor asks for their own few. */
export async function showsBySlugs(slugs: readonly string[]): Promise<ShowWithLastAired[]> {
  return rows<ShowWithLastAired>(sql`
select ${SUMMARY_COLUMNS},
    (select max(${airDate("e")})::text from radio_events e where e.series_id = s.id) as "lastAired"
from radio_series s
where ${inList(sql`s.slug`, slugs)}`);
}
