import { existsSync } from "node:fs";

// The same local Postgres the pipeline defaults to (compose.yaml).
const LOCAL_ADMIN_URL = "postgres://audio_scraper:audio_scraper@localhost:5440/audio_scraper";
const LOCAL_READER_URL =
  "postgres://audio_scraper_site:audio_scraper_site@localhost:5440/audio_scraper";
const LOCAL_MARKER_URL =
  "postgres://audio_scraper_site_marks:audio_scraper_site_marks@localhost:5440/audio_scraper";

// The admin URL lives apart from .env.local, which Next loads into the running site. A run
// given another server's file (`--env-file=.env.hosted`) takes nothing from the local ones.
if (!process.env.DATABASE_ADMIN_URL) {
  for (const file of [".env.admin", ".env.local"]) {
    if (existsSync(file)) process.loadEnvFile(file);
  }
}

export const adminUrl = process.env.DATABASE_ADMIN_URL ?? LOCAL_ADMIN_URL;

/** The site's read-only login. */
export function readerUrl(): string {
  return loginUrl("DATABASE_URL", LOCAL_READER_URL);
}

/** The login the site writes visitors' concert marks as. */
export function markerUrl(): string {
  return loginUrl("MARKS_DATABASE_URL", LOCAL_MARKER_URL);
}

/** A login's local default is only for the local admin, so a real server never gets a login
 * whose password is written in this repository. */
function loginUrl(variable: string, local: string): string {
  const url = process.env[variable];
  if (url) return url;
  if (process.env.DATABASE_ADMIN_URL) {
    throw new Error(`Set ${variable} too: that login's name and password for that server.`);
  }
  return local;
}
