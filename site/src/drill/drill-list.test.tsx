import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DrillList } from "@/drill/drill-list";
import type { ListRow } from "@/list/rows";
import messages from "../../messages/en.json";

const render = (rows: ListRow[], start?: number, limit?: number, above?: ["song"]) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages}>
      <DrillList rows={rows} start={start} limit={limit} above={above} under="Khruangbin" />
    </NextIntlClientProvider>,
  );

const row = (key: string, node?: ListRow["node"]): ListRow => ({
  key,
  href: `/x/${key}`,
  title: `Title ${key}`,
  node,
});

describe("DrillList", () => {
  it("offers to open rows that have something under them, closed at first", () => {
    const html = render([row("a", { kind: "artist", id: 1 })]);
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-label="What’s under Title a"');
    expect(html).not.toContain("aria-controls");
  });

  it("gives no button to a row with nothing to open or that would open back to what is above", () => {
    for (const html of [
      render([row("b")]),
      render([row("b", { kind: "episode", id: 1 })], undefined, undefined, ["song"]),
    ]) {
      expect(html).not.toContain("<button");
      expect(html).toContain('href="/x/b"');
    }
  });

  it("draws no concert mark on the server, as the page is the same for everyone", () => {
    const html = render([{ ...row("c"), concert: { id: 3, name: "Apr 12, 2025" } }]);
    expect(html).not.toContain("data-concert-mark");
    expect(html).toContain('href="/x/c"');
  });

  it("shows the first rows of a long list, numbered from the first shown, and offers the rest", () => {
    const rows = Array.from({ length: 25 }, (_, index) => row(`r${index}`));
    const html = render(rows, 1, 20);
    expect(html.match(/<li/g)).toHaveLength(20);
    expect(html).toContain('aria-label="Show all 25 under Khruangbin"');
    expect(html).toContain(">Show all 25<");
    expect(render(rows.slice(0, 20), 1, 20)).not.toContain("Show all");
    expect(render([row("a"), row("b")], 51)).toContain('<ol start="51"');
  });
});
