import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { nameKey } from "@/search/fold";
import { appliedFilters } from "@/stats/applied-filters.helpers";
import { findPicked } from "@/stats/focus";
import { parseStatsQuery } from "@/stats/stats-query";
import { artistStat, songStat } from "@/testing/stats-rows";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages });
const tc = createTranslator({ locale: "en", messages, namespace: "countries" });

const azra = artistStat("Azra", { nameKey: nameKey("Azra") });
const balkan = songStat("Balkan", {
  artist: "Azra",
  artists: [{ id: azra.id, name: azra.name, slug: azra.slug, nameKey: azra.nameKey }],
});

const applied = (
  address: Record<string, string | string[]>,
  tab: "played" | "highlights" = "played",
) => {
  const query = parseStatsQuery({ show: "sample-show", ...address });
  const picked = findPicked(query.artist, query.song, [balkan], [azra]);
  return appliedFilters(query, tab, picked, t, tc);
};

const params = (href: string | null) =>
  [...new URL(href ?? "/", "https://site.test").searchParams].toSorted();

describe("appliedFilters", () => {
  it("lists nothing, and offers no clear all, while only the show is picked", () => {
    expect(applied({})).toEqual({ filters: [], clearAllHref: null });
  });

  it("names each set filter in the order of the form", () => {
    const set = applied({
      from: "2026-01-01",
      to: "2026-02-13",
      e: ["1", "2"],
      country: "YU",
      genre: ["Pop", "Rock"],
      rfrom: "1985",
      rto: "1990",
    });
    expect(set.filters.map((filter) => filter.text)).toEqual([
      "From Jan 1, 2026",
      "Until Feb 13, 2026",
      "2 picked episodes",
      "Only from Yugoslavia",
      "Pop",
      "Rock",
      "Released 1985–1990",
    ]);
    expect(set.filters[4]?.removeLabel).toBe("Remove Pop");
  });

  it("removes one filter, or one genre, and keeps the rest", () => {
    const set = applied({ from: "2026-01-01", genre: ["Pop", "Rock"], country: "YU", except: "1" });
    const byKey = Object.fromEntries(set.filters.map((filter) => [filter.key, filter.removeHref]));
    expect(params(byKey.from ?? null)).toEqual([
      ["country", "YU"],
      ["except", "1"],
      ["genre", "Pop"],
      ["genre", "Rock"],
      ["show", "sample-show"],
    ]);
    expect(params(byKey["genre-Pop"] ?? null)).toContainEqual(["genre", "Rock"]);
    expect(params(byKey["genre-Pop"] ?? null)).not.toContainEqual(["genre", "Pop"]);
    expect(params(byKey.countries ?? null).map(([name]) => name)).not.toContain("except");
  });

  it("says which end of a release range is open", () => {
    expect(applied({ rfrom: "1985" }).filters[0]?.text).toBe("Released from 1985");
    expect(applied({ rto: "1990" }).filters[0]?.text).toBe("Released until 1990");
  });

  it("names a picked artist and song as matched, and removes each on its own", () => {
    const set = applied({ artist: "azra", song: "balkan" });
    expect(set.filters.map((filter) => filter.text)).toEqual(["By Azra", "Balkan – Azra"]);
    expect(params(set.filters[0]?.removeHref ?? null)).toEqual([
      ["show", "sample-show"],
      ["song", "Balkan – Azra"],
    ]);
    expect(params(set.filters[1]?.removeHref ?? null)).toEqual([
      ["artist", "azra"],
      ["show", "sample-show"],
    ]);
  });

  it("names an artist or song that didn't air by the address's own text", () => {
    expect(applied({ artist: "nobody" }).filters[0]?.text).toBe("By nobody");
  });

  it("clears every filter at once but keeps the show and the tab", () => {
    const set = applied({ from: "2026-01-01", genre: "Pop", artist: "Azra" }, "highlights");
    expect(new URL(set.clearAllHref ?? "/", "https://site.test").pathname).toBe(
      "/stats/highlights",
    );
    expect(params(set.clearAllHref)).toEqual([["show", "sample-show"]]);
  });

  it("leaves clear all out when one filter's own remove does the same", () => {
    expect(applied({ genre: "Pop" }).clearAllHref).toBeNull();
  });
});
