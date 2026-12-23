import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { parse } from "pg-connection-string";

const SITE = fileURLToPath(new URL("../..", import.meta.url));

// A fixed name, never the database DATABASE_URL points at, so loading it can't replace real data.
export const FIXTURES_DATABASE = "audio_scraper_fixtures";

export function withDatabase(url: string, database: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

export function scratchName(prefix: string): string {
  return `${prefix}_${randomBytes(6).toString("hex")}`;
}

async function admin<T>(adminUrl: string, work: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

/** A fresh database holding the sample runs, loaded through the pipeline's own `load` (which
 * also applies its migrations); returns the admin URL for it. Replaces one of that name. */
export async function loadSampleDatabase(adminUrl: string, name: string): Promise<string> {
  await dropDatabase(adminUrl, name);
  await admin(adminUrl, (client) =>
    client.query(`create database ${client.escapeIdentifier(name)}`),
  );
  const databaseUrl = withDatabase(adminUrl, name);
  try {
    execFileSync("uv", ["run", "--project", "../pipeline", "on-air", "load", "--offline"], {
      cwd: SITE,
      // The load's summary goes to stderr too, so a skipped run is explained where it fails.
      stdio: ["ignore", process.stderr, "inherit"],
      env: {
        ...process.env,
        AUDIO_SCRAPER_DATABASE_URL: databaseUrl,
        AUDIO_SCRAPER_DATA_DIR: "fixtures/data",
        AUDIO_SCRAPER_SHOWS_DIR: "fixtures/shows",
        AUDIO_SCRAPER_BANDS_DIR: "fixtures/bands",
      },
    });
  } catch (error) {
    await dropDatabase(adminUrl, name);
    throw error;
  }
  return databaseUrl;
}

export async function dropDatabase(adminUrl: string, name: string): Promise<void> {
  if (name === parse(adminUrl).database) throw new Error("refusing to drop the admin database");
  await admin(adminUrl, (client) =>
    client.query(`drop database if exists ${client.escapeIdentifier(name)} with (force)`),
  );
}

export async function dropRole(adminUrl: string, name: string): Promise<void> {
  await admin(adminUrl, (client) =>
    client.query(`drop role if exists ${client.escapeIdentifier(name)}`),
  );
}
