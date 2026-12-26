import { describe, expect, it } from "vitest";
import { artistHeaderView } from "@/artist/artist-header.helpers";
import type { ArtistHub } from "@/artist/artist-hub";
import type { Artist } from "@/artist/queries";
import type { LiveSeries } from "@/live/queries";
import { liveSeries } from "@/testing/live-rows";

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

const live = liveSeries({
  id: 1,
  name: "Azra",
  artistSlug: "azra",
  concerts: 3,
  known: 2,
  songs: 40,
  firstDate: "1980-01-01",
  lastDate: "1990-04-12",
});

const hub = (
  radio: Partial<Artist> | null = {},
  concerts: LiveSeries | null = null,
): ArtistHub => ({
  slug: "azra",
  name: "Azra",
  radio: radio ? { ...artist, ...radio } : undefined,
  live: concerts ?? undefined,
});

describe("artistHeaderView", () => {
  it("shows a photo instead of a song cover, and lists its countries on one line, each only when it has some", () => {
    expect(artistHeaderView(hub(), null, t, tc)).toMatchObject({ photo: null, countries: null });
    const photo = {
      url: "https://example.com/a.jpg",
      pageUrl: "https://commons.wikimedia.org/wiki/File:A.jpg",
      author: null,
      licence: null,
      licenceUrl: null,
    };
    expect(
      artistHeaderView(hub({ photo, songCover: "https://example.com/c.jpg" }), null, t, tc),
    ).toMatchObject({ photo, songCover: null });
    // A band seen only live shows its photo too.
    expect(artistHeaderView(hub(null, { ...live, photo }), null, t, tc).photo).toBe(photo);
    // With both, the live band's photo wins over the radio artist's.
    const livePhoto = { ...photo, url: "https://example.com/live.jpg" };
    expect(artistHeaderView(hub({ photo }, { ...live, photo: livePhoto }), null, t, tc).photo).toBe(
      livePhoto,
    );
    expect(artistHeaderView(hub({ countries: ["RS", "YU"] }), null, t, tc).countries).toBe(
      "Serbia · former.YU",
    );
  });

  it("gives the radio's counts over the days it aired, one day once", () => {
    expect(artistHeaderView(hub(), null, t, tc).radioFacts).toBe(
      'units.plays {"count":3} · units.songs {"count":2} · units.episodes {"count":2} · ' +
        'artist.playedOn {"date":"Jan 5, 2026"}',
    );
    expect(artistHeaderView(hub({ lastAired: "2026-03-01" }), null, t, tc).radioFacts).toContain(
      'artist.playedFrom {"first":"Jan 5, 2026","last":"Mar 1, 2026"}',
    );
  });

  it("opens the highlights of its main show, none when no show aired it", () => {
    expect(artistHeaderView(hub(), null, t, tc).highlightsHref).toBeNull();
    const href = artistHeaderView(hub({ mainShow: "sample" }), null, t, tc).highlightsHref;
    const search = new URL(href ?? "", "https://x").searchParams;
    expect([search.get("show"), search.get("artist")]).toEqual(["sample", "Azra"]);
  });

  it("names the radio and live lines only when there are both, and gives a band tabs", () => {
    expect(artistHeaderView(hub(), null, t, tc)).toMatchObject({ liveFacts: null, tabs: null });
    const both = artistHeaderView(hub({}, live), "radio", t, tc);
    expect(both.radioFacts).toMatch(/^artist\.onRadio /);
    expect(both.liveFacts).toMatch(/^artist\.live /);
    expect(both.tabs).toEqual([
      { href: "/artists/azra", text: "artist.tabs.concerts", current: false },
      { href: "/artists/azra/songs", text: "artist.tabs.songs", current: false },
      { href: "/artists/azra/highlights", text: "artist.tabs.highlights", current: false },
      { href: "/artists/azra/radio", text: "artist.tabs.radio", current: true },
    ]);
    const liveOnly = artistHeaderView(hub(null, live), "songs", t, tc);
    expect(liveOnly).toMatchObject({ radioFacts: null, highlightsHref: null });
    expect(liveOnly.tabs).toEqual([
      { href: "/artists/azra", text: "artist.tabs.concerts", current: false },
      { href: "/artists/azra/songs", text: "artist.tabs.songs", current: true },
      { href: "/artists/azra/highlights", text: "artist.tabs.highlights", current: false },
    ]);
    expect(liveOnly.liveFacts).toMatch(/^units\.concerts /);
  });
});
