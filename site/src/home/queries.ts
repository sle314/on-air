import { sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";

export interface SiteTotals {
  concerts: number;
  bands: number;
  liveSongs: number;
  shows: number;
  episodes: number;
  radioSongs: number;
}

/** How much the site holds, live and on the radio, for the home page. */
export async function siteTotals(): Promise<SiteTotals> {
  "use cache";
  cacheLoadedData();
  const [totals] = await rows<SiteTotals>(sql`
    select
        (select count(*)::int from events where kind = 'concert') as concerts,
        (select count(*)::int from series where kind = 'live') as bands,
        (select count(distinct recording)::int from live_plays) as "liveSongs",
        (select count(*)::int from radio_series) as shows,
        (select count(*)::int from radio_events e
            join analysis_runs r on r.episode_id = e.id) as episodes,
        (select count(distinct recording)::int from radio_plays) as "radioSongs"`);
  return totals ?? { concerts: 0, bands: 0, liveSongs: 0, shows: 0, episodes: 0, radioSongs: 0 };
}
