import { describe, expect, it } from "vitest";
import { incompletePageView } from "@/episode/incomplete-page.helpers";
import type { IncompleteEpisode } from "@/episode/queries";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;

const episode: IncompleteEpisode = {
  id: 1,
  title: "Episode 1",
  airDate: "2026-03-01",
  imageUrl: null,
  durationS: 3600,
  analysed: true,
  incomplete: true,
  url: "https://www.mixcloud.com/sample/episode-1/",
  showSlug: "sample-show",
  showName: "Sample Show",
  failed: 2,
  failedAt: [],
};

describe("incompletePageView", () => {
  it("is empty without incomplete episodes", () => {
    expect(incompletePageView([], t)).toEqual({ empty: true, rows: [] });
  });

  it("says where the unchecked clips start", () => {
    const [row] = incompletePageView([{ ...episode, failedAt: [65, 3600] }], t).rows;
    expect(row?.detail).toContain('incomplete.uncheckedAt {"times":"1:05, 1:00:00"}');
  });

  it("counts the unchecked clips when the run didn't record where they start", () => {
    const view = incompletePageView([episode], t);
    expect(view.empty).toBe(false);
    expect(view.rows[0]?.detail).toContain('incomplete.uncheckedCount {"count":2}');
  });
});
