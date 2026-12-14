import { randomBytes } from "node:crypto";
import pg from "pg";
import type { TestProject } from "vitest/node";
import { adminUrl } from "../../scripts/lib/env";
import {
  dropDatabase,
  dropRole,
  loadSampleDatabase,
  scratchName,
} from "../../scripts/lib/fixtures";
import { ensureReader } from "../../scripts/lib/reader";

declare module "vitest" {
  export interface ProvidedContext {
    adminUrl: string;
    databaseUrl: string | null;
  }
}

async function reachable(url: string): Promise<boolean> {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 2000 });
  try {
    await client.connect();
    return true;
  } catch {
    return false;
  } finally {
    await client.end().catch(() => {});
  }
}

/** Loads the sample runs into a fresh database and reads it as a login of its own, so tests
 * never touch the developer's data or login. Without a local Postgres the database tests are
 * skipped, except in CI, where they must run. */
export default async function setup(project: TestProject) {
  project.provide("adminUrl", adminUrl);
  if (!process.env.CI && !(await reachable(adminUrl))) {
    project.provide("databaseUrl", null);
    return;
  }
  const name = scratchName("test_site");
  const cleanUp = async () => {
    await dropDatabase(adminUrl, name);
    await dropRole(adminUrl, name);
  };
  const databaseAdminUrl = await loadSampleDatabase(adminUrl, name);
  const reader = new URL(databaseAdminUrl);
  reader.username = name;
  reader.password = randomBytes(12).toString("hex");
  try {
    await ensureReader(databaseAdminUrl, reader.toString());
  } catch (error) {
    await cleanUp();
    throw error;
  }
  project.provide("databaseUrl", reader.toString());
  return cleanUp;
}
