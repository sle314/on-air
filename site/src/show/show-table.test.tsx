import { createTranslator, NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { artistRow } from "@/list/rows";
import { ARTIST_TABLE } from "@/show/table-specs";
import type { ArtistStat } from "@/stats/queries";
import { artistStat } from "@/testing/stats-rows";
import messages from "../../messages/en.json";

vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: "table") =>
    createTranslator({ locale: "en", messages, namespace }),
}));

const { ShowTable } = await import("@/show/show-table");
const t = createTranslator({ locale: "en", messages });

const artists: ArtistStat[] = Array.from({ length: 120 }, (_, index) =>
  artistStat(`Artist ${index + 1}`, {
    id: index + 1,
    nameKey: `artist ${index + 1}`,
    slug: `artist-${index + 1}`,
    countries: index % 2 === 0 ? ["GB"] : ["HR", "YU"],
    plays: 200 - index,
  }),
);

const render = async (query: Record<string, string>) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages}>
      {
        await ShowTable({
          searchParams: Promise.resolve(query),
          rows: Promise.resolve(artists),
          spec: ARTIST_TABLE,
          sortLabels: { plays: "Most played", recent: "Most recent", name: "Name" },
          letterLabel: "Name starts with",
          base: "/shows/x/artists",
          toRow: (artist) => artistRow(artist, t),
          emptyText: "Nothing yet",
        })
      }
    </NextIntlClientProvider>,
  );

describe("ShowTable", () => {
  it("shows a page of 20 ranked from where the page starts, with page links above and below", async () => {
    const html = await render({ page: "2" });
    expect(html).toContain('<ol start="21"');
    expect(html.match(/href="\/artists\//g)).toHaveLength(20);
    expect(html).toContain("Artist 21");
    expect(html).not.toContain(">Artist 20<");
    expect(html.match(/<a rel="prev"[^>]*href="\/shows\/x\/artists"/g)).toHaveLength(2);
    expect(html.match(/<a rel="next"[^>]*href="\/shows\/x\/artists\?page=3"/g)).toHaveLength(2);
    expect(html).toMatch(/aria-current="page" aria-label="Page 2"/);
    expect(html).toContain('aria-label="Pages"');
    expect(html).toContain('aria-label="Pages, after the list"');
  });

  it("offers page sizes, keeping the choice in the page links", async () => {
    const html = await render({ size: "50", page: "2" });
    expect(html).toContain('<ol start="51"');
    expect(html).toMatch(/aria-current="page"[^>]*href="\/shows\/x\/artists\?size=50"[^>]*>50</);
    expect(html).toContain('href="/shows/x/artists?size=100"');
    expect(html).toContain('href="/shows/x/artists">20<');
    expect(html).toMatch(/<a rel="next"[^>]*href="\/shows\/x\/artists\?page=3&amp;size=50"/);
  });

  it("numbers nothing once a letter is chosen", async () => {
    const html = await render({ letter: "a", page: "2" });
    expect(html).toContain("<ul");
    expect(html).not.toContain("<ol");
  });

  it("offers the rows' countries by name, keeping the sort and size", async () => {
    const html = await render({ sort: "name", size: "50", country: "YU", page: "3" });
    expect(html).toContain("Only from Yugoslavia");
    expect(html).toContain('<input type="hidden" name="sort" value="name"/>');
    expect(html).toContain('<input type="hidden" name="size" value="50"/>');
    expect(html).not.toContain('name="page"');
    expect(html.indexOf("United Kingdom")).toBeLessThan(html.indexOf(">Yugoslavia<"));
    expect(html).toContain('checked="" value="YU"');
    expect(html.match(/href="\/artists\//g)).toHaveLength(10);
    expect(html).toContain('href="/shows/x/artists?sort=name&amp;country=YU&amp;size=50"');
  });

  it("says when no row comes from the chosen countries", async () => {
    const html = await render({ country: "RS" });
    expect(html).toContain("Nothing from these countries.");
  });

  it("says when the table has nothing at all", async () => {
    const html = renderToStaticMarkup(
      await ShowTable({
        searchParams: Promise.resolve({}),
        rows: Promise.resolve([] as ArtistStat[]),
        spec: ARTIST_TABLE,
        sortLabels: { plays: "", recent: "", name: "" },
        letterLabel: "",
        base: "/x",
        toRow: (artist) => artistRow(artist, t),
        emptyText: "Nothing yet",
      }),
    );
    expect(html).toContain("Nothing yet");
    expect(html).not.toContain("<nav");
  });
});
