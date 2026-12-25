import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import type { ArtistSummary } from "@/db/sql";
import { myFavoritesView } from "@/favorites/my-favorites-section.helpers";
import type { BandConcert, LiveSeries } from "@/live/queries";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages });
const tc = createTranslator({ locale: "en", messages, namespace: "countries" });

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
  photo: null,
};

const concert: BandConcert = {
  id: 7,
  date: "2024-03-01",
  dayOrder: 0,
  venue: "Hall",
  city: "Town",
  country: null,
  cityId: 1,
  tour: null,
  songs: 12,
  seriesId: 4,
  bandName: "The Sample Band",
  artistSlug: "the-sample-band",
  imageUrl: null,
};

describe("myFavoritesView", () => {
  it("lists only the kinds the visitor starred, each row to remove and none opening, artists and bands as one", () => {
    const view = myFavoritesView(
      {
        songs: [],
        artists: [
          { kind: "band", band },
          {
            kind: "artist",
            artist: { ...artist, lastAired: "2026-01-09" },
            lastPlayed: "2026-03-01",
          },
        ],
        shows: [],
        episodes: [],
        concerts: [concert],
      },
      t,
      tc,
    );
    expect(view.empty).toBe(false);
    expect(view.sections.map((section) => [section.title, section.headingId])).toEqual([
      ["Artists", "favorites-artists"],
      ["Concerts", "favorites-concerts"],
    ]);
    expect(view.sections[1]?.rows.map((row) => [row.concert, row.favorite])).toEqual([
      [
        undefined,
        {
          kind: "concert",
          ref: 7,
          name: "The Sample Band, Mar 1, 2024, Hall, Town",
          remove: true,
        },
      ],
    ]);
    expect(view.sections[0]?.rows.map((row) => [row.title, row.favorite])).toEqual([
      [
        "The Sample Band",
        { kind: "artist", ref: "the-sample-band", name: "The Sample Band", remove: true },
      ],
      ["Leon Bridges", { kind: "artist", ref: "leon-bridges", name: "Leon Bridges", remove: true }],
    ]);
    expect(view.sections[0]?.rows[1]?.detail).toBe(
      "1 song · last Jan 9, 2026 · played live Mar 1, 2026",
    );
    expect(view.sections.flatMap((section) => section.rows.map((row) => row.node))).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });
});
