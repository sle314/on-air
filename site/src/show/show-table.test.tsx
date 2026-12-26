import { createTranslator, NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { artistRow } from "@/list/rows";
import type { Kept } from "@/show/show-table.helpers";
import { ARTIST_TABLE } from "@/show/table-specs";
import type { ArtistStat } from "@/stats/queries";
import { artistStat } from "@/testing/stats-rows";
import { english as t } from "@/testing/translate";
import messages from "../../messages/en.json";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: "table") =>
    createTranslator({ locale: "en", messages, namespace }),
}));

const { ShowTable } = await import("@/show/show-table");

const artists: ArtistStat[] = Array.from({ length: 120 }, (_, index) =>
  artistStat(`Artist ${index + 1}`, {
    id: index + 1,
    nameKey: `artist ${index + 1}`,
    slug: `artist-${index + 1}`,
    countries: index % 2 === 0 ? ["GB"] : ["HR", "YU"],
    plays: 200 - index,
  }),
);

const render = async (
  query: Record<string, string>,
  {
    rows = artists,
    filters,
    keep,
  }: {
    rows?: ArtistStat[];
    filters?: ReactNode;
    keep?: (rows: ArtistStat[]) => Promise<Kept<ArtistStat>>;
  } = {},
) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages}>
      {
        await ShowTable({
          searchParams: Promise.resolve(query),
          rows: () => Promise.resolve(rows),
          spec: ARTIST_TABLE,
          sortLabels: { plays: "Most played", recent: "Most recent", name: "Name" },
          filters,
          keep,
          letterLabel: "Name starts with",
          base: "/shows/x/artists",
          toRow: (artist) => artistRow(artist, t),
          emptyText: "Nothing yet",
        })
      }
    </NextIntlClientProvider>,
  );

describe("ShowTable", () => {
  it("puts the page's own filters and the countries in one panel before the sort, and keeps it on an empty table", async () => {
    const filters = <span data-own-filter />;
    const html = await render({}, { filters });
    expect(html.indexOf("data-own-filter")).toBeLessThan(html.indexOf("From any country"));
    expect(html.indexOf("From any country")).toBeLessThan(html.indexOf("Sort by"));
    const empty = await render({}, { rows: [], filters });
    expect(empty).toContain("data-own-filter");
    expect(empty).toContain("Nothing yet");
    expect(await render({}, { rows: [] })).not.toContain("rounded-xl");
  });

  it("shows a page of 20 ranked from where the page starts, with page links above and below, unnumbered under a letter", async () => {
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
    const lettered = await render({ letter: "a", page: "2" });
    expect(lettered).toContain("<ul");
    expect(lettered).not.toContain("<ol");
  });

  it("offers page sizes, keeping the choice in the page links", async () => {
    const html = await render({ size: "50", page: "2" });
    expect(html).toContain('<ol start="51"');
    expect(html).toMatch(/aria-current="page"[^>]*href="\/shows\/x\/artists\?size=50"[^>]*>50</);
    expect(html).toContain('href="/shows/x/artists?size=100"');
    expect(html).toContain('href="/shows/x/artists">20<');
    expect(html).toMatch(/<a rel="next"[^>]*href="\/shows\/x\/artists\?page=3&amp;size=50"/);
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

  it("counts the rows over the chosen air dates, keeping them in its links and forms", async () => {
    const rows = vi.fn(() => Promise.resolve(artists));
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={messages}>
        {
          await ShowTable({
            searchParams: Promise.resolve({
              to: "2026-01-01",
              from: "2026-03-01",
              sort: "name",
              letter: "a",
            }),
            rows,
            spec: ARTIST_TABLE,
            sortLabels: { plays: "", recent: "", name: "" },
            letterLabel: "Name starts with",
            base: "/x",
            toRow: (artist) => artistRow(artist, t),
            emptyText: "Nothing yet",
          })
        }
      </NextIntlClientProvider>,
    );
    expect(rows).toHaveBeenCalledWith({ from: "2026-01-01", to: "2026-03-01" }, {});
    expect(html).toContain('name="from" value="2026-01-01"');
    expect(html).toContain('<input type="hidden" name="sort" value="name"/>');
    expect(html).toContain('<input type="hidden" name="letter" value="a"/>');
    expect(html).toContain(
      'href="/x?sort=name&amp;from=2026-01-01&amp;to=2026-03-01&amp;letter=a"',
    );
    expect(html).toMatch(
      /aria-label="Clear the start date"[^>]*href="\/x\?sort=name&amp;to=2026-03-01&amp;letter=a"/,
    );
  });

  it("keeps the date fields when nothing aired between the dates", async () => {
    const html = renderToStaticMarkup(
      await ShowTable({
        searchParams: Promise.resolve({ from: "2030-01-01" }),
        rows: () => Promise.resolve([] as ArtistStat[]),
        spec: ARTIST_TABLE,
        sortLabels: { plays: "", recent: "", name: "" },
        letterLabel: "",
        base: "/x",
        toRow: (artist) => artistRow(artist, t),
        emptyText: "Nothing yet",
      }),
    );
    expect(html).toContain("Nothing played between these dates.");
    expect(html).toContain('name="from"');
    expect(html).not.toContain("Nothing yet");
  });

  it("leaves out the rows a page's filters narrow away, keeping the dates and countries", async () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={messages}>
        {
          await ShowTable({
            searchParams: Promise.resolve({}),
            rows: () => Promise.resolve(artists),
            spec: { ...ARTIST_TABLE, dated: true },
            sortLabels: { plays: "", recent: "", name: "" },
            base: "/x",
            toRow: (artist) => artistRow(artist, t),
            emptyText: "Nothing yet",
            narrow: (rows) => rows.filter((artist) => artist.id === 2),
          })
        }
      </NextIntlClientProvider>,
    );
    expect(html).toContain("Artist 2<");
    expect(html).not.toContain("Artist 1<");
    expect(html).toContain('name="from"');
    expect(html).toContain('name="country"');
  });

  it("says nothing matches when the request's own filter keeps no row, and why it kept all when it couldn't apply", async () => {
    const none = await render({}, { keep: async () => ({ rows: [], note: null }) });
    expect(none).toContain("Nothing matches these filters.");
    expect(none).not.toContain("Nothing yet");
    const all = await render({}, { keep: async (rows) => ({ rows, note: "Kept every row" }) });
    expect(all).toContain("Kept every row");
    expect(all).toContain("Artist 1<");
  });

  it("says when no row comes from the chosen countries, or the table has nothing at all", async () => {
    expect(await render({ country: "RS" })).toContain("Nothing from these countries.");
    const html = renderToStaticMarkup(
      await ShowTable({
        searchParams: Promise.resolve({}),
        rows: () => Promise.resolve([] as ArtistStat[]),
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
