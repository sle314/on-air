import { describe, expect, it } from "vitest";
import { liveStatsView, pickedBand } from "@/live/live-stats-page.helpers";
import { liveSeries } from "@/testing/live-rows";
import { english } from "@/testing/translate";

const bands = [
  liveSeries({ id: 1, name: "Zebra", artistSlug: "zebra" }),
  liveSeries({ id: 2, name: "Abba", artistSlug: "abba" }),
];

describe("live stats", () => {
  it("picks the band the address names, and none for a slug of no band", () => {
    expect(pickedBand({ band: "zebra" }, bands)?.id).toBe(1);
    expect(pickedBand({ band: "nobody" }, bands)).toBeNull();
    expect(pickedBand({}, bands)).toBeNull();
  });

  it("offers every band by name, marks the one picked, and switches back to the radio", () => {
    const view = liveStatsView(bands, bands[0] ?? null, [], english);
    expect(view.bands.map((band) => band.name)).toEqual(["Abba", "Zebra"]);
    expect(view.picked).toEqual({ slug: "zebra", name: "Zebra" });
    expect(view.switched.choices.map((choice) => [choice.href, choice.current])).toEqual([
      ["/stats/live", true],
      ["/stats", false],
    ]);
  });
});
