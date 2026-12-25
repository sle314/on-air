import { describe, expect, it } from "vitest";
import { liveBandsView } from "@/live/live-bands.helpers";
import type { LiveSeries } from "@/live/queries";

const t = (key: string) => key;
const band = (id: number): LiveSeries => ({
  id,
  name: `Band ${id}`,
  artistSlug: `band-${id}`,
  concerts: 1,
  known: 1,
  songs: 1,
  firstDate: "2025-01-01",
  lastDate: "2025-01-01",
  imageUrl: null,
  photo: null,
});
const bands = Array.from({ length: 45 }, (_, index) => band(index + 1));

describe("liveBandsView", () => {
  it("pages the bands apart from the concerts, keeping the concert table's address", () => {
    const view = liveBandsView(bands, { bandpage: "3", band: "7", page: "2" }, t);
    expect(view.rows.map((row) => row.title)).toEqual([
      "Band 41",
      "Band 42",
      "Band 43",
      "Band 44",
      "Band 45",
    ]);
    expect(view.pages).toMatchObject({ page: 3, pages: 3 });
    expect(view.pages.hrefFor(1)).toBe("/live?band=7&page=2");
    expect(view.sizes?.choices.map((choice) => choice.href)).toEqual([
      "/live?band=7&page=2",
      "/live?band=7&page=2&bandsize=50",
      "/live?band=7&page=2&bandsize=100",
    ]);
  });

  it("offers no page size while every band fits on one page, and clamps a page past the end", () => {
    const view = liveBandsView(bands.slice(0, 3), { bandpage: "9" }, t);
    expect(view.sizes).toBeNull();
    expect(view.pages).toMatchObject({ page: 1, pages: 1 });
    expect(view.rows).toHaveLength(3);
  });
});
