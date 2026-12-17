import { type SQL, sql } from "drizzle-orm";
import { airDate } from "@/db/sql";

/** Which episodes stats count: any mix of one show, an air date range and picked episodes. */
export interface StatsScope {
  show?: number;
  /** First and last air day counted, as "2026-01-31". */
  from?: string;
  to?: string;
  episodes?: number[];
}

export function inScope({ show, from, to, episodes }: StatsScope): SQL {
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
