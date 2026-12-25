import { describe, expect, it } from "vitest";
import { ANY_SONG } from "@/db/scope";
import { liveScope, liveSongRow, liveSongsPageView } from "@/live/live-songs-page.helpers";
import type { LiveSeries } from "@/live/queries";
import type { SongStat } from "@/stats/queries";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;

const band: LiveSeries = {
  id: 4,
  name: "The Band",
  artistSlug: "the-band",
  concerts: 3,
  known: 2,
  songs: 40,
  firstDate: "2001-01-01",
  lastDate: "2025-04-12",
  imageUrl: null,
};

const theBand = { id: 1, name: "The Band", nameKey: "band", slug: "the-band" };
const writer = { id: 2, name: "Someone", nameKey: "someone", slug: "someone" };

const song = (overrides: Partial<SongStat>): SongStat => ({
  trackId: 9,
  slug: "own-song",
  title: "Own Song",
  artist: "The Band",
  songKey: "band|own song",
  coverUrl: null,
  edition: null,
  artists: [theBand],
  recording: "r9",
  countries: [],
  plays: 3,
  episodes: 2,
  firstAired: "2024-01-01",
  lastAired: "2025-04-12",
  firstReleased: null,
  genre: null,
  label: null,
  ...overrides,
});

const pages = { songs: new Set(["own-song"]), artists: new Set(["someone"]) };
const scope = liveScope(4, { from: "2025-01-01", to: null });

describe("liveSongRow", () => {
  it("links the band's own song and its concerts, and stars it once it aired", () => {
    expect(liveSongRow(song({}), band, pages, t, scope)).toEqual({
      key: "song-9",
      href: "/artists/the-band/songs/own-song",
      title: "Own Song",
      artists: undefined,
      detail: 'live.lastPlayed {"date":"Apr 12, 2025"}',
      count: 'units.plays {"count":3}',
      image: null,
      badge: undefined,
      node: { kind: "song", id: 9, scope: { series: 4, from: "2025-01-01", ...ANY_SONG } },
      favorite: {
        kind: "song",
        ref: "own-song",
        name: 'favorites.songName {"title":"Own Song","artist":"The Band"}',
      },
    });
    const neverAired = liveSongRow(song({ slug: "live-only" }), band, pages, t, scope);
    expect(neverAired.favorite).toBeUndefined();
  });

  it("marks a cover, linking whose song it is only when they have a page", () => {
    const cover = song({ slug: "borrowed", title: "Borrowed", artist: "Someone" });
    const linked = liveSongRow({ ...cover, artists: [writer] }, band, pages, t, scope);
    expect(linked).toMatchObject({
      href: "/artists/the-band/songs/borrowed",
      artists: [{ href: "/artists/someone", name: "Someone" }],
      badge: { text: "concert.cover" },
    });
    expect(linked.detail).not.toContain("Someone");
    const unlinked = liveSongRow(
      { ...cover, artists: [{ ...writer, slug: "nobody" }] },
      band,
      pages,
      t,
      scope,
    );
    expect(unlinked.artists).toBeUndefined();
    expect(unlinked.detail).toContain("Someone");
  });

  it("tells the band's own song by its credit when no artist is linked", () => {
    expect(liveSongRow(song({ artists: [] }), band, pages, t, scope).badge).toBeUndefined();
    const cover = song({ artists: [], artist: "Someone" });
    expect(liveSongRow(cover, band, pages, t, scope).badge).toMatchObject({
      text: "concert.cover",
    });
  });
});

describe("liveSongsPageView", () => {
  const tours = [
    { id: 7, name: "Big Tour", concerts: 12, firstDate: "2023-05-01", lastDate: "2024-02-03" },
    { id: 8, name: "Short Tour", concerts: 1, firstDate: "2022-06-01", lastDate: "2022-06-01" },
  ];

  it("addresses the band's Songs tab, its rows opening within the table's dates", () => {
    const view = liveSongsPageView(band, { songs: [], artists: [] }, [], t);
    expect(view.base).toBe("/artists/the-band/songs");
    expect(view.emptyText).toBe("live.noSongs");
    expect(view.tours.pickers).toEqual([]);
    expect(view.toRow(song({}), { from: null, to: "2024-12-31" }, {}).node?.scope).toEqual({
      series: 4,
      to: "2024-12-31",
      ...ANY_SONG,
    });
  });

  it("keeps to the tour the address picks, when it is one of the band's", () => {
    const view = liveSongsPageView(band, { songs: [], artists: [] }, tours, t);
    expect(view.tours.carry).toEqual(["tour"]);
    expect(view.tours.pickers[0]?.options).toEqual([
      { value: "7", text: 'tours.option {"name":"Big Tour","count":12,"years":"2023–2024"}' },
      { value: "8", text: 'tours.option {"name":"Short Tour","count":1,"years":"2022"}' },
    ]);
    const all = { from: null, to: null };
    expect(view.scope(all, { tour: "7" })).toEqual({ series: 4, tour: 7, ...ANY_SONG });
    expect(view.toRow(song({}), all, { tour: "8" }).node?.scope).toMatchObject({ tour: 8 });
    // Another band's tour, or no tour at all, keeps every concert.
    expect(view.scope(all, { tour: "99" })).toEqual({ series: 4, ...ANY_SONG });
    expect(view.scope(all, { tour: "x" })).toEqual({ series: 4, ...ANY_SONG });
  });
});
