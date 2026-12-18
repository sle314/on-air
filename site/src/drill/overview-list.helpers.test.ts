import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import {
  overviewCountryFilterView,
  overviewHref,
  overviewListView,
} from "@/drill/overview-list.helpers";
import { ARTIST_TABLE } from "@/show/table-specs";
import { artistStat } from "@/testing/stats-rows";
import messages from "../../messages/en.json";

const tc = createTranslator({ locale: "en", messages, namespace: "countries" });

describe("overviewHref", () => {
  it("moves one list, keeping the rest of the address and leaving out a first page", () => {
    expect(overviewHref("/shows/x", { artists: "3", songs: "2" }, "songs", 4)).toBe(
      "/shows/x?artists=3&songs=4",
    );
    expect(overviewHref("/stats", { e: ["3", "9"] }, "songs", 2)).toBe("/stats?e=3&e=9&songs=2");
    expect(overviewHref("/shows/x", { songs: "2" }, "songs", 1)).toBe("/shows/x");
  });
});

const artists = Array.from({ length: 25 }, (_, index) =>
  artistStat(`Artist ${index + 1}`, {
    id: index + 1,
    countries: index % 2 === 0 ? ["GB"] : ["YU"],
    plays: 100 - index,
  }),
);

const list = {
  param: "artists",
  base: "/x",
  rows: artists,
  spec: ARTIST_TABLE,
  toRow: (artist: (typeof artists)[number]) => ({
    key: artist.slug,
    href: "/a",
    title: artist.name,
  }),
};

describe("overviewListView", () => {
  it("shows the address's page of this list, in the default order", () => {
    const view = overviewListView({ ...list, raw: { artists: "2", sort: "name", songs: "3" } });
    expect(view.rows.map((shown) => shown.title)).toEqual(
      artists.slice(10, 20).map((artist) => artist.name),
    );
    expect(view).toMatchObject({ start: 11, page: 2, pages: 3, nothingFromCountries: false });
    expect(view.hrefFor(3)).toBe("/x?sort=name&songs=3&artists=3");
  });

  it("keeps the rows to the address's countries, saying when they leave nothing", () => {
    const view = overviewListView({ ...list, raw: { country: "YU" } });
    const fromYugoslavia = artists.filter((artist) => artist.countries.includes("YU"));
    expect(view.rows.map((shown) => shown.title)).toEqual(
      fromYugoslavia.slice(0, 10).map((artist) => artist.name),
    );
    expect(view.pages).toBe(2);
    expect(overviewListView({ ...list, raw: { country: "RS" } }).nothingFromCountries).toBe(true);
    expect(overviewListView({ ...list, rows: [], raw: {} }).nothingFromCountries).toBe(false);
  });
});

describe("overviewCountryFilterView", () => {
  it("offers the given countries and those already picked, by name, if any", () => {
    expect(overviewCountryFilterView({ country: "RS", except: "1" }, ["GB"], tc)).toEqual({
      offered: [
        { code: "RS", name: "Serbia" },
        { code: "GB", name: "United Kingdom" },
      ],
      filter: { countries: ["RS"], except: true },
    });
    expect(overviewCountryFilterView({}, [], tc)).toBeNull();
  });
});
