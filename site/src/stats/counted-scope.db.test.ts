import { beforeAll, describe, expect, it } from "vitest";
import { showRangeScope } from "@/stats/counted-scope";
import { skipWithoutDatabase } from "@/testing/db";
import { sampleShowId } from "@/testing/sample";

describe.skipIf(skipWithoutDatabase)("showRangeScope", () => {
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
});
