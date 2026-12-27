import { describe, expect, it } from "vitest";
import { liveStatsView, pickedBandHref } from "@/live/live-stats-page.helpers";
import { liveSeries } from "@/testing/live-rows";
import { english } from "@/testing/translate";

const bands = [
  liveSeries({ id: 1, name: "Zebra", artistSlug: "zebra" }),
  liveSeries({ id: 2, name: "Abba", artistSlug: "abba" }),
];

describe("concert stats", () => {
  it("offers every band by name, each opening its own stats", () => {
    expect(liveStatsView(bands, english).bands.map((band) => band.name)).toEqual(["Abba", "Zebra"]);
    expect(pickedBandHref("zebra")).toBe("/artists/zebra/highlights");
  });
});
