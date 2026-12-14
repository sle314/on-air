import { existsSync } from "node:fs";

// The same local Postgres the pipeline defaults to (compose.yaml).
const LOCAL_ADMIN_URL = "postgres://audio_scraper:audio_scraper@localhost:5440/audio_scraper";
const LOCAL_READER_URL =
  "postgres://audio_scraper_site:audio_scraper_site@localhost:5440/audio_scraper";

// The admin URL lives apart from .env.local, which Next loads into the running site.
for (const file of [".env.admin", ".env.local"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}

export const adminUrl = process.env.DATABASE_ADMIN_URL ?? LOCAL_ADMIN_URL;

/** The site's login. Its local default is only for the local admin, so a real server never
 * gets a login whose password is written in this repository. */
export function readerUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  if (process.env.DATABASE_ADMIN_URL) {
    throw new Error("Set DATABASE_URL too: the site's login and password for that server.");
  }
  return LOCAL_READER_URL;
}
