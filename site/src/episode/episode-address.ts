import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { airDate } from "@/db/sql";

/** An episode's air date, or undefined when there is no such episode. Uncached: the proxy that
 * asks runs before any cache. */
export async function episodeAirDate(id: number): Promise<string | undefined> {
  const [found] = await rows<{ airDate: string }>(
    sql`select ${airDate("e")}::text as "airDate" from radio_events e where e.id = ${id}`,
  );
  return found?.airDate;
}
