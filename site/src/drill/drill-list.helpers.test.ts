import { describe, expect, it } from "vitest";
import {
  childLimit,
  drillListView,
  FIRST_CHILDREN,
  openableNode,
  openedView,
  rowControlSelector,
} from "@/drill/drill-list.helpers";
import type { ListRow } from "@/list/rows";

const row = (key: string, node?: ListRow["node"]): ListRow => ({
  key,
  href: `/x/${key}`,
  title: key,
  node,
});

const view = (rows: ListRow[], options: Partial<Parameters<typeof drillListView>[0]> = {}) =>
  drillListView({ rows, start: 1, numbered: true, above: [], all: false, ...options });

describe("openableNode", () => {
  it("opens a row to what is under it unless that is already shown anywhere above", () => {
    const artist = row("a", { kind: "artist", id: 1 });
    expect(openableNode(artist, [])).toEqual({ kind: "artist", id: 1 });
    expect(openableNode(artist, ["song"])).toBeUndefined();
    expect(openableNode(row("b"), [])).toBeUndefined();
    const above = ["artist", "song"] as const;
    expect(openableNode(row("e", { kind: "episode", id: 3 }), above)).toBeUndefined();
    expect(openableNode(row("s", { kind: "song", id: 4 }), above)).toEqual({ kind: "song", id: 4 });
    expect(openableNode(row("e", { kind: "episode", id: 3 }), ["song", "artist"])).toBeUndefined();
  });
});

describe("drillListView", () => {
  const rows = Array.from({ length: 12 }, (_, index) => row(`r${index}`));

  it("numbers the rows from start and sizes the rank column for the last", () => {
    const shown = view(rows.slice(0, 3), { start: 98 });
    expect(shown.items.map((item) => item.rank)).toEqual([98, 99, 100]);
    expect(shown.rankDigits).toBe(3);
    expect(view(rows.slice(0, 3), { numbered: false }).items[0]?.rank).toBeUndefined();
  });

  it("keeps rows past the limit back until all are asked for", () => {
    const limited = view(rows, { limit: 10 });
    expect(limited.items).toHaveLength(10);
    expect(limited).toMatchObject({ truncated: true, total: 12, rankDigits: 2 });
    expect(view(rows, { limit: 10, all: true })).toMatchObject({ truncated: false });
    expect(view(rows.slice(0, 10), { limit: 10 }).truncated).toBe(false);
  });

  it("leaves a gutter only when some row opens", () => {
    expect(view([row("a")]).gutter).toBe(false);
    expect(view([row("a"), row("b", { kind: "song", id: 2 })]).gutter).toBe(true);
    expect(view([row("b", { kind: "episode", id: 2 })], { above: ["song"] }).gutter).toBe(false);
  });
});

describe("rowControlSelector", () => {
  it("finds the link or button of one of the list's own rows", () => {
    expect(rowControlSelector(20)).toBe(":scope > * > li:nth-child(21) :is(a, button)");
  });
});

describe("openedView", () => {
  it("shows the rows with their note, or says what is empty instead of an empty list", () => {
    const rows = [row("a")];
    expect(openedView({ rows, note: "Incomplete", empty: "None" })).toEqual({
      note: "Incomplete",
      rows,
      empty: "None",
    });
    expect(openedView({ rows: [], empty: "No songs" })).toEqual({
      note: undefined,
      rows: null,
      empty: "No songs",
    });
  });
});

describe("childLimit", () => {
  it("shows a playlist whole and cuts other lists short", () => {
    expect(childLimit("episode")).toBeUndefined();
    expect(childLimit("concert")).toBeUndefined();
    expect(childLimit("artist")).toBe(FIRST_CHILDREN);
    expect(childLimit("song")).toBe(FIRST_CHILDREN);
  });
});

describe("drillListView's favorites", () => {
  it("watches the visitor's favorites only when a row can be starred, not on their own list", () => {
    const starred: ListRow = { ...row("s"), favorite: { kind: "song", ref: "s", name: "s" } };
    const removable: ListRow = {
      ...starred,
      favorite: { kind: "song", ref: "s", name: "s", remove: true },
    };
    expect(
      [[row("a")], [row("a"), starred], [removable]].map((rows) => view(rows).loadsFavorites),
    ).toEqual([false, true, false]);
  });
});

describe("drillListView's marks", () => {
  it("watches the visitor's marks only for concerts to mark, not on their own list", () => {
    const concert = (unmark?: true): ListRow => ({
      ...row("c"),
      concert: { id: 1, name: "c", ...(unmark ? { unmark } : {}) },
    });
    expect([[row("a")], [concert()], [concert(true)]].map((rows) => view(rows).loadsMarks)).toEqual(
      [false, true, false],
    );
  });
});
