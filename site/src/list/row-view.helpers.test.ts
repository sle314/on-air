import { describe, expect, it } from "vitest";
import { rowDetailView } from "@/list/row-view.helpers";

const row = { key: "1", href: "/s/1", title: "Song" };

describe("rowDetailView", () => {
  it("hides a row with nothing under its title", () => {
    expect(rowDetailView(row)).toEqual({ hidden: true, pieces: [] });
    expect(rowDetailView({ ...row, detail: "" }).hidden).toBe(true);
  });

  it("sets off every piece and artist after the first", () => {
    const view = rowDetailView({
      ...row,
      artists: [
        { href: "/a", name: "A" },
        { href: "/b", name: "B" },
      ],
      detailLink: { href: "/show", text: "Show" },
      detail: "2024",
    });
    expect(view).toEqual({
      hidden: false,
      pieces: [
        {
          key: "artists",
          separated: false,
          artists: [
            { href: "/a", name: "A", separated: false },
            { href: "/b", name: "B", separated: true },
          ],
        },
        { key: "show", separated: true, link: { href: "/show", text: "Show" } },
        { key: "detail", separated: true, text: "2024" },
      ],
    });
  });

  it("starts with whichever piece the row has first", () => {
    expect(rowDetailView({ ...row, detail: "2024" }).pieces).toEqual([
      { key: "detail", separated: false, text: "2024" },
    ]);
  });
});
