import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PanelList } from "@/stats/panel-list";
import type { PanelRow } from "@/stats/panel-row";

/** Each row's markup, in order. */
const items = (rows: PanelRow[]) =>
  renderToStaticMarkup(<PanelList rows={rows} />)
    .split("<li ")
    .slice(1);

describe("PanelList", () => {
  it("draws songs linked by title, with a credit when given and their plays", () => {
    const [krug, balkan] = items([
      { key: "a", kind: "song", href: "/songs/a", text: "Krug", value: "2 plays" },
      { key: "b", kind: "song", href: "/songs/b", text: "Balkan", byline: "Azra", value: "1 play" },
    ]);
    expect(krug).toMatch(/href="\/songs\/a">Krug<\/a>/);
    expect(krug).toContain(">2 plays<");
    expect(krug).not.toContain(" · ");
    expect(balkan).toContain(">Balkan</a>");
    expect(balkan).toMatch(/> · (<!-- -->)?Azra</);
    expect(balkan).toContain(">1 play<");
  });

  it("draws episodes by date with their title on hover, and a value only when given", () => {
    const [first, second, ...rest] = items([
      {
        key: "1",
        kind: "episode",
        href: "/episodes/1-2026-02-13",
        text: "Feb 13, 2026",
        hint: "Show #12",
        value: "×2",
      },
      { key: "2", kind: "episode", href: "/episodes/2-2025-11-07", text: "Nov 7, 2025" },
    ]);
    expect(rest).toEqual([]);
    expect(first).toContain('title="Show #12"');
    expect(first).toMatch(/href="\/episodes\/1-2026-02-13">Feb 13, 2026<\/a>/);
    expect(first).toContain(">×2<");
    expect(second).toMatch(/href="\/episodes\/2-2025-11-07">Nov 7, 2025<\/a><\/li>/);
  });
});
