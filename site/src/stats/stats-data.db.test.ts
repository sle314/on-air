import { beforeAll, describe, expect, it, vi } from "vitest";
import { songStats } from "@/stats/queries";
import { loadScope, loadStats } from "@/stats/stats-data";
import { parseStatsQuery } from "@/stats/stats-query";
import { skipWithoutDatabase } from "@/testing/db";
import { sampleShowId } from "@/testing/sample";

vi.mock("@/stats/queries", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/stats/queries")>();
  return { ...original, songStats: vi.fn(original.songStats) };
});

describe.skipIf(skipWithoutDatabase)("loadStats", () => {
  let show = 0;
  beforeAll(async () => {
    show = await sampleShowId();
  });

  const stats = async (query: string) =>
    loadStats(
      await loadScope(show, parseStatsQuery(Object.fromEntries(new URLSearchParams(query)))),
    );

  it("keeps only the songs a genre filter names, and only their artists", async () => {
    const all = await stats("");
    const rock = await stats("genre=Rock");
    expect(rock.scopeSongs).toEqual(all.scopeSongs);
    expect(rock.songs.length).toBeGreaterThan(0);
    expect(rock.songs.length).toBeLessThan(all.songs.length);
    expect(rock.songs.every((song) => song.genre === "Rock")).toBe(true);
    const credited = new Set(rock.songs.flatMap((song) => song.artists.map((artist) => artist.id)));
    expect(rock.artists.map((artist) => artist.id).toSorted()).toEqual([...credited].toSorted());
    expect(rock.artists.length).toBeLessThan(all.artists.length);
  });

  it("asks for nothing when the range holds no episodes", async () => {
    vi.mocked(songStats).mockClear();
    const none = await stats("from=2099-01-01");
    expect(none.inRange).toEqual([]);
    expect(none.songs).toEqual([]);
    expect(none.artists).toEqual([]);
    expect(songStats).not.toHaveBeenCalled();
  });
});
