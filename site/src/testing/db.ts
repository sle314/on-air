import pg from "pg";
import { parse } from "pg-connection-string";
import { inject } from "vitest";
import { createDatabase } from "@/db/database";
import { withDatabase } from "../../scripts/lib/fixtures";

export const databaseUrl = inject("databaseUrl");
export const skipWithoutDatabase = databaseUrl === null;
/** The test database as the login that writes visitors' concert marks. */
export const marksUrl = inject("marksUrl");

/** The admin connection to the test database itself, for setting up what a test needs. */
export function testAdminUrl(): string {
  return withDatabase(inject("adminUrl"), parse(databaseUrl ?? "").database ?? "");
}

export function testDatabase() {
  return createDatabase(databaseUrl ?? "");
}

export async function query<T extends pg.QueryResultRow>(
  url: string,
  text: string,
  values: unknown[] = [],
): Promise<T[]> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return (await client.query<T>(text, values)).rows;
  } finally {
    await client.end();
  }
}
