import { describe, expect, it } from "vitest";
import type { ShowSummary } from "@/show/queries";
import { showsPageView } from "@/show/shows-page.helpers";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;

const show: ShowSummary = {
  id: 1,
  slug: "a show",
  name: "A show",
  description: null,
  imageUrl: "https://example.com/a.jpg",
  listed: 10,
  analysed: 7,
  incomplete: 0,
};

describe("showsPageView", () => {
  it("links each show's card with its progress, empty without shows", () => {
    expect(showsPageView([], t)).toEqual({ empty: true, cards: [] });
    expect(showsPageView([show], t)).toEqual({
      empty: false,
      cards: [
        {
          id: 1,
          href: "/shows/a%20show",
          imageUrl: "https://example.com/a.jpg",
          name: "A show",
          progress: 'show.progress {"analysed":7,"listed":10}',
          favorite: { kind: "show", ref: "a show", name: "A show" },
        },
      ],
    });
  });
});
