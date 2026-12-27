import { describe, expect, it } from "vitest";
import { myConcertsTabs, withPickedBand } from "@/marks/my-concerts-tabs.helpers";
import { t } from "@/testing/translate";

describe("withPickedBand", () => {
  const { tabs } = myConcertsTabs("list", t);

  it("keeps the picked band on both views, and leaves them bare with none", () => {
    expect(withPickedBand(tabs, "7").map((tab) => tab.href)).toEqual([
      "/me?band=7",
      "/me/highlights?band=7",
    ]);
    expect(withPickedBand(tabs, null)).toBe(tabs);
  });
});
