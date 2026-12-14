import "server-only";
import { createDatabase, type Database } from "./database";

function connect(): Database {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set; see site/.env.example");
  return createDatabase(url);
}

// Hot reloads in development re-run this module; one pool per process, not per reload.
const cached = globalThis as typeof globalThis & { siteDatabase?: Database };
export const db: Database = cached.siteDatabase ?? connect();
if (process.env.NODE_ENV !== "production") cached.siteDatabase = db;
