import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as relations from "./relations";
import * as schema from "./schema";

const tables = { ...schema, ...relations };
export type Database = NodePgDatabase<typeof tables> & { $client: pg.Pool };

/** The only place that picks a driver: swapping to a pooled hosted one changes just this. */
export function createDatabase(url: string): Database {
  const pool = new pg.Pool({
    connectionString: url,
    max: 5,
    connectionTimeoutMillis: 5_000,
    // Idle connections close soon after a visit, so a hosted database can go to sleep.
    idleTimeoutMillis: 5_000,
    statement_timeout: 15_000,
    // Even if the admin URL is configured by mistake, the site can never write.
    options: "-c default_transaction_read_only=on",
  });
  // An idle client dropped by the server (a restart, an idle timeout) must not crash the site.
  pool.on("error", (error) => console.warn("db_idle_client_error", { message: error.message }));
  return drizzle(pool, { schema: tables });
}
