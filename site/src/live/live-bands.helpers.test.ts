import { describe, expect, it } from "vitest";
import { bandTile, liveBandsView } from "@/live/live-bands.helpers";
import { liveSeries } from "@/testing/live-rows";
import { english, t } from "@/testing/translate";

const band = (id: number) =>
  liveSeries({
    id,
    name: `Band ${id}`,
    artistSlug: `band-${id}`,
    concerts: 1,
    known: 1,
    songs: 1,
    firstDate: "2025-01-01",
    lastDate: "2025-01-01",
  });
const bands = Array.from({ length: 45 }, (_, index) => band(index + 1));

describe("liveBandsView", () => {
  it("pages the bands apart from the concerts, keeping the concert table's address", () => {
    const view = liveBandsView(bands, { bandpage: "2", band: "7", page: "2" }, t);
    expect(view.tiles.map((tile) => tile.name)).toEqual(bands.slice(24).map((band) => band.name));
    expect(view.pages).toMatchObject({ page: 2, pages: 2 });
    expect(view.pages.hrefFor(1)).toBe("/live?band=7&page=2");
    expect(view.sizes?.choices.map((choice) => choice.href)).toEqual([
      "/live?band=7&page=2",
      "/live?band=7&page=2&bandsize=48",
      "/live?band=7&page=2&bandsize=96",
    ]);
  });

  it("offers no page size while every band fits on one page, and clamps a page past the end", () => {
    const view = liveBandsView(bands.slice(0, 3), { bandpage: "9" }, t);
    expect(view.sizes).toBeNull();
    expect(view.pages).toMatchObject({ page: 1, pages: 1 });
    expect(view.tiles).toHaveLength(3);
  });
});

describe("bandTile", () => {
  it("names the years a band's concerts span, or the one year they all fall in", () => {
    const spread = { ...band(1), concerts: 3, lastDate: "2026-06-01" };
    expect(bandTile(spread, english).facts).toBe("3 concerts · 2025–2026");
    expect(bandTile(band(2), english).facts).toBe("1 concert · 2025");
  });
});
