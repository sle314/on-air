import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import pg from "pg";

export type Queryable = Pick<pg.Pool, "query">;

// Hot reloads in development re-run this module; one pool per process, not per reload.
const cached = globalThis as typeof globalThis & { marksPool?: pg.Pool };

/** The connection for visitors' marks and favorites, as the login that may write only those;
 * everything else the site reads goes through the read-only client. */
export function marksDatabase(url: string): pg.Pool {
  if (!cached.marksPool) {
    const pool = new pg.Pool({
      connectionString: url,
      max: 3,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 5_000,
      statement_timeout: 5_000,
    });
    pool.on("error", (error) =>
      console.warn("marks_db_idle_client_error", { message: error.message }),
    );
    attachDatabasePool(pool);
    cached.marksPool = pool;
  }
  return cached.marksPool;
}
