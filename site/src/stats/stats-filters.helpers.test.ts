import { describe, expect, it } from "vitest";
import { airDate } from "@/i18n/format";
import type { ScopeEpisode } from "@/stats/queries";
import { episodePickerView, genrePickerView } from "@/stats/stats-filters.helpers";

describe("genrePickerView", () => {
  it("is hidden with nothing to offer or clear", () => {
    expect(genrePickerView([], []).hidden).toBe(true);
    expect(genrePickerView([], ["Rock"]).hidden).toBe(false);
    expect(genrePickerView(["Rock"], []).hidden).toBe(false);
  });

  it("puts the ticked genres first, each once, and is clearable once any is ticked", () => {
    const view = genrePickerView(["Jazz", "Pop", "Rock"], ["Rock", "Ska"]);
    expect(view.offered.map((option) => option.value)).toEqual(["Rock", "Ska", "Jazz", "Pop"]);
    expect(view.offered[0]).toEqual({ value: "Rock", label: "Rock" });
    expect(view.cleared).toBe(true);
    expect(genrePickerView(["Jazz"], []).cleared).toBe(false);
  });
});

describe("episodePickerView", () => {
  const episode = (id: number, airDate: string): ScopeEpisode => ({
    id,
    title: `Episode ${id}`,
    airDate,
    imageUrl: null,
    durationS: 3600,
    analysed: true,
    incomplete: false,
    url: "https://example.com",
  });

  it("ticks the picked episodes and keys each box by whether it is ticked", () => {
    const view = episodePickerView([2], [episode(1, "2026-01-01"), episode(2, "2026-02-01")]);
    expect(view.episodes.map(({ id, ticked, tickedKey }) => [id, ticked, tickedKey])).toEqual([
      [1, false, "false"],
      [2, true, "true"],
    ]);
    expect(view.episodes[0]?.title).toBe("Episode 1");
    expect(view.episodes[0]?.day).toBe(airDate("2026-01-01"));
  });

  it("ticks nothing when the whole range counts", () => {
    const view = episodePickerView(null, [episode(1, "2026-01-01")]);
    expect(view.episodes[0]?.ticked).toBe(false);
  });
});
