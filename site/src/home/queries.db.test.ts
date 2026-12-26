import { describe, expect, it } from "vitest";
import { siteTotals } from "@/home/queries";
import { skipWithoutDatabase } from "@/testing/db";

describe.skipIf(skipWithoutDatabase)("siteTotals", () => {
  it("counts the concerts, bands and songs they played, and the radio's shows, episodes and songs", async () => {
    expect(await siteTotals()).toEqual({
      concerts: 4,
      bands: 2,
      liveSongs: 6,
      shows: 2,
      episodes: 6,
      radioSongs: 10,
    });
  });
});
