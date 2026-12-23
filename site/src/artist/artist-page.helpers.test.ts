import { describe, expect, it } from "vitest";
import { artistPageView } from "@/artist/artist-page.helpers";
import type { Artist } from "@/artist/queries";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;
const tc = (key: string) => key;

const artist: Artist = {
  id: 1,
  name: "Azra",
  nameKey: "azra",
  slug: "azra",
  countries: [],
  plays: 3,
  songs: 2,
  episodes: 2,
  firstAired: "2026-01-05",
  lastAired: "2026-01-05",
  photo: null,
  songCover: null,
  mainShow: null,
};

const view = (fields: Partial<Artist> = {}) =>
  artistPageView({ artist: { ...artist, ...fields }, songs: [], t, tc });

describe("artistPageView", () => {
  it("credits a photo and lists its countries on one line, each only when it has some", () => {
    expect(view()).toMatchObject({ credit: null, countries: null });
    expect(
      view({
        photo: {
          url: "https://example.com/a.jpg",
          pageUrl: "https://commons.wikimedia.org/wiki/File:A.jpg",
          author: null,
          licence: null,
          licenceUrl: null,
        },
      }).credit,
    ).toEqual({ key: "artist.photoFrom", host: "commons.wikimedia.org", author: "" });
    expect(view({ countries: ["RS", "YU"] }).countries).toBe("Serbia · former.YU");
  });

  it("tells whether it aired on one day only", () => {
    expect(view()).toMatchObject({ airedOnce: true, firstAired: "Jan 5, 2026" });
    expect(view({ lastAired: "2026-03-01" })).toMatchObject({
      airedOnce: false,
      firstAired: "Jan 5, 2026",
      lastAired: "Mar 1, 2026",
    });
  });

  it("links the artist's concerts only when a band's setlists are loaded for them", () => {
    expect(view().liveHref).toBeNull();
    const live = {
      id: 1,
      name: "Azra",
      artistSlug: "azra",
      concerts: 1,
      known: 1,
      songs: 1,
      firstDate: null,
      lastDate: null,
    };
    expect(artistPageView({ artist, songs: [], live, t, tc }).liveHref).toBe("/artists/azra/live");
  });

  it("opens the highlights of its main show, none when no show aired it", () => {
    expect(view().highlightsHref).toBeNull();
    const href = view({ mainShow: "sample" }).highlightsHref;
    const search = new URL(href ?? "", "https://x").searchParams;
    expect([search.get("show"), search.get("artist")]).toEqual(["sample", "Azra"]);
  });
});
