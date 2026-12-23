import { describe, expect, it } from "vitest";
import { playedLiveRows } from "@/live/played-live.helpers";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;

const performance = {
  bandName: "The Band",
  artistSlug: "the-band",
  songSlug: "a-song",
  title: "A Song",
  plays: 3,
  concerts: 2,
  lastDate: "2025-04-12",
};

describe("playedLiveRows", () => {
  it("titles a row by the band on a song's page, and by the song on its artist's", () => {
    const [byBand] = playedLiveRows([performance], "band", t);
    expect(byBand).toEqual({
      key: "the-band|a-song",
      href: "/artists/the-band/songs/a-song",
      title: "The Band",
      detail: 'units.concerts {"count":2} · live.lastPlayed {"date":"Apr 12, 2025"}',
      count: 'units.plays {"count":3}',
    });
    const [bySong] = playedLiveRows([performance], "song", t);
    expect(bySong?.title).toBe("A Song");
    expect(bySong?.detail).toMatch(/^The Band · /);
  });
});
