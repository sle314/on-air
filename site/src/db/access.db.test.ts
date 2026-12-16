import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { createDatabase } from "@/db/database";
import { airings, episodes, plays, recordings, shows } from "@/db/schema";
import { databaseUrl, query, skipWithoutDatabase, testAdminUrl, testDatabase } from "@/testing/db";

describe.skipIf(skipWithoutDatabase)("read-only database access", () => {
  const db = testDatabase();
  afterAll(() => db.$client.end());

  it("reads the sample data as the site's login", async () => {
    const counts = await Promise.all([db.$count(shows), db.$count(episodes), db.$count(plays)]);
    expect(counts).toEqual([1, 7, 15]);
  });

  it("refuses writes", async () => {
    await expect(
      query(databaseUrl ?? "", "update shows set name = 'changed'"),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it("never writes through the site's client, even as the admin", async () => {
    const admin = createDatabase(testAdminUrl());
    try {
      await expect(admin.execute(sql`update shows set name = 'changed'`)).rejects.toMatchObject({
        cause: { code: "25006" },
      });
    } finally {
      await admin.$client.end();
    }
  });

  it("reads both views with typed columns", async () => {
    const shown = await db.select().from(recordings);
    const heard = await db.select().from(airings);
    expect(shown).toHaveLength(8);
    expect(heard).toHaveLength(14);
    expect(heard[0]).toEqual({
      episodeId: expect.any(Number),
      recording: expect.any(String),
      trackId: expect.any(Number),
      startS: expect.any(Number),
      endS: expect.any(Number),
      hits: expect.any(Number),
    });
  });
});
