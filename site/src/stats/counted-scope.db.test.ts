import { beforeAll, describe, expect, it } from "vitest";
import { countedScope, showRangeScope } from "@/stats/counted-scope";
import { skipWithoutDatabase } from "@/testing/db";
import { sampleEpisodeIds, sampleShowId } from "@/testing/sample";

describe.skipIf(skipWithoutDatabase)("counted scope", () => {
  let show = 0;
  beforeAll(async () => {
    show = await sampleShowId();
  });

  it("moves a range's ends in to its episodes, so ranges holding the same ones count alike", async () => {
    const wide = await showRangeScope(show, { from: "2026-01-01", to: "2026-12-31" });
    const narrow = await showRangeScope(show, { from: "2026-01-09", to: "2026-02-13" });
    expect(wide).toEqual({ series: show, from: "2026-01-09", to: "2026-02-13" });
    expect(narrow).toEqual(wide);
    expect(await showRangeScope(show, { from: null, to: null })).toEqual({ series: show });
  });

  it("drops picked episodes the range leaves out, counting the whole range once none are left", async () => {
    const episodeId = await sampleEpisodeIds(show);
    const [newest, oldest] = [episodeId("2026-02-13"), episodeId("2025-11-07")];
    const kept = await countedScope(show, "2026-02-13", undefined, [newest, oldest]);
    expect(kept.episodes).toEqual([newest]);
    expect(kept.counted).toEqual({ series: show, from: "2026-02-13", episodes: [newest] });
    const none = await countedScope(show, "2026-02-13", undefined, [oldest]);
    expect(none.episodes).toBeNull();
    expect(none.counted).toEqual({ series: show, from: "2026-02-13" });
  });
});
