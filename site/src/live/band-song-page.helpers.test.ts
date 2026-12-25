import { describe, expect, it } from "vitest";
import { bandSongPageView } from "@/live/band-song-page.helpers";
import { liveScope } from "@/live/live-songs-page.helpers";
import type { BandSong, LiveSeries } from "@/live/queries";
import { EVERY_DATE } from "@/live/tours.helpers";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;
const tc = (key: string) => key;

const band: LiveSeries = {
  id: 4,
  name: "The Band",
  artistSlug: "the-band",
  concerts: 5,
  known: 4,
  songs: 40,
  firstDate: "2001-01-01",
  lastDate: "2025-04-12",
  imageUrl: null,
  photo: null,
};

const theBand = { id: 1, name: "The Band", nameKey: "band", slug: "the-band" };
const writer = { id: 2, name: "Someone", nameKey: "someone", slug: "someone" };

const song = (overrides: Partial<BandSong> = {}): BandSong => ({
  trackId: 9,
  slug: "own-song",
  title: "Own Song",
  artist: "The Band",
  songKey: "band|own song",
  coverUrl: null,
  photo: null,
  artists: [theBand],
  edition: null,
  recording: "r",
  plays: 3,
  concerts: 2,
  opened: 1,
  closed: 0,
  encores: 2,
  firstPlayed: "2024-01-02",
  lastPlayed: "2025-04-12",
  ...overrides,
});

const NO_PAGES = { artists: [] };

describe("bandSongPageView", () => {
  it("counts the band's own song against the concerts with a known setlist", () => {
    const view = bandSongPageView({ band, song: song(), pages: NO_PAGES, t, tc });
    expect(view.writtenBy).toBeNull();
    expect(view.facts).toBe(
      'units.plays {"count":3} · units.concerts {"count":2} · ' +
        'bandSong.share {"share":0.5,"under":"no"} · ' +
        'live.playedFrom {"first":"Jan 2, 2024","last":"Apr 12, 2025"}',
    );
    // A role it never had is left out.
    expect(view.roles).toBe('bandSong.opened {"count":1} · bandSong.encores {"count":2}');
    expect(view.base).toBe("/artists/the-band/songs/own-song");
    // Every song a band played has its own page, and can be starred.
    expect([view.songHref, view.favorite]).toEqual([
      "/songs/own-song",
      {
        kind: "song",
        ref: "own-song",
        name: 'favorites.songName {"title":"Own Song","artist":"The Band"}',
      },
    ]);
    expect(view.scope).toEqual(liveScope(4, EVERY_DATE));
    const concert = (id: number, date: string) => ({
      id,
      date,
      dayOrder: 0,
      venue: null,
      city: null,
      country: null,
      cityId: id,
      tour: null,
      songs: 1,
    });
    const rows = [concert(1, "2024-06-01"), concert(2, "2025-04-12")];
    expect(view.narrow(rows, { from: "2025-01-01", to: null }).map((kept) => kept.id)).toEqual([2]);
  });

  it("names whose song a cover is, linked when they have a page", () => {
    const cover = song({ slug: "borrowed", artist: "Someone", artists: [writer] });
    const linked = bandSongPageView({
      band,
      song: cover,
      pages: { artists: ["someone"] },
      t,
      tc,
    });
    expect(linked.writtenBy).toBe("bandSong.writtenBy");
    expect(linked.writers).toEqual([{ href: "/artists/someone", name: "Someone" }]);
    expect(linked.writerName).toBeNull();
    const unlinked = bandSongPageView({ band, song: cover, pages: NO_PAGES, t, tc });
    expect(unlinked.writers).toEqual([]);
    expect(unlinked.writerName).toBe("Someone");
  });

  it("gives one date for a song played on one day, and no roles when it had none", () => {
    const once = song({ firstPlayed: "2025-04-12", opened: 0, encores: 0 });
    const view = bandSongPageView({ band, song: once, pages: NO_PAGES, t, tc });
    expect(view.facts).toContain('live.playedOn {"date":"Apr 12, 2025"}');
    expect(view.roles).toBeUndefined();
  });
});
