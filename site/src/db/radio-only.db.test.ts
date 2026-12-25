import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { artistBySlug, creditedArtistSlugs, getArtist } from "@/artist/queries";
import { rows } from "@/db/client";
import { searchArtists, searchSongs } from "@/search/queries";
import { airedSongSlugs, getSong } from "@/song/queries";
import { artistStats, songStats } from "@/stats/queries";
import { skipWithoutDatabase } from "@/testing/db";

// The sample band is seen only live: its songs have pages, but the radio's own lists, search,
// stats and the sitemap count only what aired.
describe.skipIf(skipWithoutDatabase)("concerts on radio pages", () => {
  it("give the band no radio artist page, and its own songs a song page", async () => {
    const band = await artistBySlug("the-sample-band");
    expect(band).toBeDefined();
    expect(await getArtist(band ?? 0)).toBeUndefined();
    const [own] = await rows<{ id: number }>(
      sql`select id::int from tracks where key = 'live:sample band|sample original'`,
    );
    expect(own).toBeDefined();
    expect(await getSong(own?.id ?? 0)).toMatchObject({ title: "Sample Original" });
  });

  it("leave them out of the radio's search, lists, stats and the sitemap", async () => {
    expect((await searchSongs("sample")).rows).toEqual([]);
    expect((await searchArtists("sample band")).rows).toEqual([]);
    expect(await creditedArtistSlugs()).not.toContain("the-sample-band");
    expect((await airedSongSlugs()).filter((slug) => slug.includes("sample"))).toEqual([]);
    expect((await artistStats({})).map((artist) => artist.name)).not.toContain("The Sample Band");
    expect((await songStats({})).map((song) => song.title)).not.toContain("Sample Original");
  });

  it("are loaded, so these checks have something to leave out", async () => {
    const [concerts] = await rows<{ n: number }>(
      sql`select count(*)::int as n from events where kind = 'concert'`,
    );
    expect(concerts?.n).toBe(4);
  });
});
