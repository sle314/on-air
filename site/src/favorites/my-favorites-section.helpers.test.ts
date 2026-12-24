import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import type { ArtistSummary } from "@/db/sql";
import { myFavoritesView } from "@/favorites/my-favorites-section.helpers";
import type { LiveSeries } from "@/live/queries";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages });

const artist: ArtistSummary = {
  id: 1,
  name: "Leon Bridges",
  nameKey: "leon bridges",
  slug: "leon-bridges",
  plays: 2,
  songs: 1,
  imageUrl: null,
};

const band: LiveSeries = {
  id: 4,
  name: "The Sample Band",
  artistSlug: "the-sample-band",
  concerts: 3,
  known: 2,
  songs: 4,
  firstDate: null,
  lastDate: null,
  imageUrl: null,
};

describe("myFavoritesView", () => {
  it("lists only the kinds the visitor starred, each row to remove, artists and bands as one", () => {
    const view = myFavoritesView(
      {
        songs: [],
        artists: [
          { kind: "band", band },
          { kind: "artist", artist },
        ],
        shows: [],
        episodes: [],
      },
      t,
    );
    expect(view.empty).toBe(false);
    expect(view.sections.map((section) => [section.title, section.headingId])).toEqual([
      ["Artists", "favorites-artists"],
    ]);
    expect(view.sections[0]?.rows.map((row) => [row.title, row.favorite])).toEqual([
      [
        "The Sample Band",
        { kind: "artist", ref: "the-sample-band", name: "The Sample Band", remove: true },
      ],
      ["Leon Bridges", { kind: "artist", ref: "leon-bridges", name: "Leon Bridges", remove: true }],
    ]);
  });
});
