import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { artistRow } from "@/list/rows";
import { carriedOf, showTableView } from "@/show/show-table.helpers";
import { ARTIST_TABLE } from "@/show/table-specs";
import { artistStat } from "@/testing/stats-rows";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages });
const tc = createTranslator({ locale: "en", messages, namespace: "countries" });
const tt = createTranslator({ locale: "en", messages, namespace: "table" });

const artists = Array.from({ length: 30 }, (_, index) =>
  artistStat(`Artist ${index + 1}`, {
    id: index + 1,
    nameKey: `artist ${index + 1}`,
    slug: `artist-${index + 1}`,
    countries: index % 2 === 0 ? ["GB"] : ["YU"],
    plays: 100 - index,
  }),
);

const table = {
  all: artists,
  spec: ARTIST_TABLE,
  sortLabels: { plays: "Plays", recent: "Recent", name: "Name" },
  base: "/x",
  toRow: (artist: (typeof artists)[number]) => artistRow(artist, t),
};

describe("showTableView", () => {
  it("links every sort and page from the address's state", () => {
    const view = showTableView({ ...table, raw: { sort: "name", page: "2" } }, tc, tt);
    expect(view.empty).toBe(false);
    expect(view.sorts.current).toBe("name");
    expect(view.sorts.choices.map((choice) => choice.href)).toEqual([
      "/x",
      "/x?sort=recent",
      "/x?sort=name",
    ]);
    expect(view.pages.page).toBe(2);
    expect(view.pages.hrefFor(1)).toBe("/x?sort=name");
    expect(view.letters.hrefFor("a")).toBe("/x?sort=name&letter=a");
    expect(view.rows).toHaveLength(10);
    expect(view.start).toBe(21);
    expect(view.numbered).toBe(false);
  });

  it("offers page sizes only above the smallest", () => {
    expect(
      showTableView({ ...table, raw: {} }, tc, tt).sizes?.choices.map((choice) => choice.text),
    ).toEqual(["20", "50", "100"]);
    expect(
      showTableView({ ...table, raw: {}, all: artists.slice(0, 20) }, tc, tt).sizes,
    ).toBeNull();
  });

  it("keeps a sort and size off their defaults in the country filter, offering a picked country no row has", () => {
    const view = showTableView({ ...table, raw: { sort: "name", size: "50" } }, tc, tt);
    expect(view.countries?.keep).toEqual({ sort: "name", size: "50" });
    expect(view.countries?.offered.map((country) => country.code)).toEqual(["GB", "YU"]);
    expect(showTableView({ ...table, raw: {} }, tc, tt).countries?.keep).toEqual({});
    const picked = showTableView({ ...table, raw: { country: "RS" } }, tc, tt);
    expect(picked.countries?.offered.map((country) => country.code)).toContain("RS");
  });

  it("keys the rows by their date range, so rows opened in another range close", () => {
    expect(showTableView({ ...table, raw: {} }, tc, tt).rangeKey).toBe("~");
    expect(
      showTableView({ ...table, raw: { from: "2020-01-01", to: "2021-01-01" } }, tc, tt).rangeKey,
    ).toBe("2020-01-01~2021-01-01");
  });

  it("keeps the filters it carries in every link, form and row, and keys rows by them", () => {
    const view = showTableView(
      { ...table, raw: { from: "2020-01-01", tour: "7" }, carried: { tour: "7" } },
      tc,
      tt,
    );
    expect(view.sorts.choices.every((choice) => choice.href.endsWith("tour=7"))).toBe(true);
    expect(view.range?.keep).toContainEqual({ name: "tour", value: "7" });
    expect(view.range?.clearHref).toMatch(/\?tour=7$/);
    expect(view.rangeKey).toBe("2020-01-01~?tour=7");
    expect(carriedOf({ tour: ["7", "8"], sort: "x" }, ["tour", "letter"])).toEqual({ tour: "7" });
  });

  it("says why nothing is shown", () => {
    const fromNowhere = showTableView({ ...table, raw: { country: "RS" } }, tc, tt);
    expect(fromNowhere.emptyNote).toBe(tc("nothing"));
    const noLetter = showTableView({ ...table, raw: { letter: "z" } }, tc, tt);
    expect(noLetter.emptyNote).toBe(tt("emptyLetter"));
    const noRows = showTableView({ ...table, raw: { from: "2020-01-01" }, all: [] }, tc, tt);
    expect(noRows).toMatchObject({ empty: false, emptyNote: tt("emptyDates") });
    expect(showTableView({ ...table, raw: {} }, tc, tt).emptyNote).toBeNull();
    expect(showTableView({ ...table, raw: {}, all: [] }, tc, tt).empty).toBe(true);
  });

  it("keeps the controls and says nothing matches when a page's filters leave no row", () => {
    const narrowed = showTableView(
      { ...table, raw: {}, narrow: (rows) => rows.slice(0, 3) },
      tc,
      tt,
    );
    expect(narrowed.rows).toHaveLength(3);
    expect(narrowed.sizes).toBeNull();
    const none = showTableView(
      {
        ...table,
        spec: { ...ARTIST_TABLE, dated: true },
        raw: { country: "GB" },
        narrow: () => [],
      },
      tc,
      tt,
    );
    expect(none).toMatchObject({ empty: false, emptyNote: tt("noMatch") });
    expect(none.range).not.toBeNull();
    expect(none.countries?.offered.map((country) => country.code)).toEqual(["GB"]);
    const fromNowhere = showTableView(
      {
        ...table,
        spec: { ...ARTIST_TABLE, dated: true },
        raw: { country: "RS" },
        narrow: (rows) => rows.slice(0, 3),
      },
      tc,
      tt,
    );
    expect(fromNowhere.emptyNote).toBe(tc("nothing"));
    expect(fromNowhere.countries?.offered.map((country) => country.code)).toContain("RS");
    const nothingAtAll = showTableView({ ...table, raw: {}, all: [], narrow: () => [] }, tc, tt);
    expect(nothingAtAll.empty).toBe(true);
  });

  it("narrows over the range the address asks for, with the values it carries", () => {
    const asked: unknown[] = [];
    showTableView(
      {
        ...table,
        spec: { ...ARTIST_TABLE, dated: true },
        raw: { from: "2026-02-01", to: "2026-01-01" },
        carried: { tour: "3" },
        narrow: (rows, range, carried) => {
          asked.push(range, carried);
          return rows;
        },
      },
      tc,
      tt,
    );
    expect(asked[0]).toMatchObject({ from: "2026-01-01", to: "2026-02-01" });
    expect(asked[1]).toEqual({ tour: "3" });
  });
});
