import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { createDatabase } from "@/db/database";
import { detections, events, radioPlays, recordings, series } from "@/db/schema";
import { databaseUrl, query, skipWithoutDatabase, testAdminUrl, testDatabase } from "@/testing/db";

describe.skipIf(skipWithoutDatabase)("read-only database access", () => {
  const db = testDatabase();
  afterAll(() => db.$client.end());

  it("refuses writes as the site's login, and through the site's client even as the admin", async () => {
    await expect(
      query(databaseUrl ?? "", "update series set name = 'changed'"),
    ).rejects.toMatchObject({ code: "42501" });
    const admin = createDatabase(testAdminUrl());
    try {
      await expect(admin.execute(sql`update series set name = 'changed'`)).rejects.toMatchObject({
        cause: { code: "25006" },
      });
    } finally {
      await admin.$client.end();
    }
  });

  it("reads the sample data as the site's login, both views with typed columns", async () => {
    const counts = await Promise.all([db.$count(series), db.$count(events), db.$count(detections)]);
    expect(counts).toEqual([4, 10, 17]);
    const shown = await db.select().from(recordings);
    const heard = await db.select().from(radioPlays);
    // Every recording, the three only the sample bands play live included.
    expect(shown).toHaveLength(13);
    expect(heard).toHaveLength(16);
    expect(heard[0]).toEqual({
      eventId: expect.any(Number),
      recording: expect.any(String),
      trackId: expect.any(Number),
      startS: expect.any(Number),
      endS: expect.any(Number),
      hits: expect.any(Number),
    });
  });
});
