import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import type { SQL } from "drizzle-orm";
import { createDatabase, type Database } from "./database";

function connect(): Database {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set; see site/.env.example");
  const database = createDatabase(url);
  // On Vercel, closes idle connections before the instance is paused; elsewhere it does nothing.
  attachDatabasePool(database.$client);
  return database;
}

// Hot reloads in development re-run this module; one pool per process, not per reload.
const cached = globalThis as typeof globalThis & { siteDatabase?: Database };
export const db: Database = cached.siteDatabase ?? connect();
if (process.env.NODE_ENV !== "production") cached.siteDatabase = db;

export async function rows<T>(query: SQL): Promise<T[]> {
  return (await db.execute(query)).rows as T[];
}
