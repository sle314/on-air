import { describe, expect, it } from "vitest";
import type { ArtistSummary } from "@/db/sql";
import type { EpisodeWithShow } from "@/episode/queries";
import type { LiveSeries } from "@/live/queries";
import { type FoundFavorites, favoriteLists, favoriteRefs } from "@/marks/my-favorites.helpers";
import type { ShowSummary } from "@/show/queries";
import type { SongWithPlays } from "@/song/queries";

const artist = (slug: string): ArtistSummary => ({
  id: slug.length,
  name: slug,
  nameKey: slug,
  slug,
  plays: 1,
  songs: 1,
  imageUrl: null,
});

const band = (id: number, artistSlug: string): LiveSeries => ({
  id,
  name: artistSlug,
  artistSlug,
  concerts: 1,
  known: 1,
  songs: 1,
  firstDate: null,
  lastDate: null,
  imageUrl: null,
});

const song = (slug: string): SongWithPlays => ({
  trackId: slug.length,
  slug,
  title: slug,
  artist: "someone",
  songKey: slug,
  coverUrl: null,
  artists: [],
  edition: null,
  plays: 1,
  lastAired: "2026-01-09",
});

const show = (slug: string): ShowSummary => ({
  id: slug.length,
  slug,
  name: slug,
  description: null,
  imageUrl: null,
  listed: 1,
  analysed: 1,
  incomplete: 0,
});

const episode = (id: number): EpisodeWithShow => ({
  id,
  title: `episode ${id}`,
  airDate: "2026-01-09",
  imageUrl: null,
  durationS: 60,
  analysed: true,
  incomplete: false,
  url: "https://example.com/",
  showSlug: null,
  showName: null,
});

const nothing: FoundFavorites = { songs: [], artists: [], shows: [], episodes: [], bands: [] };

describe("favoriteRefs", () => {
  it("splits the favorites by kind, keeping their order", () => {
    expect(
      favoriteRefs([
        { kind: "song", ref: "b" },
        { kind: "episode", ref: 7 },
        { kind: "artist", ref: "x" },
        { kind: "song", ref: "a" },
        { kind: "show", ref: "s" },
        { kind: "episode", ref: 3 },
      ]),
    ).toEqual({ songs: ["b", "a"], artists: ["x"], shows: ["s"], episodes: [7, 3] });
  });
});

describe("favoriteLists", () => {
  it("lists what was found in the favorites' order, leaving out what wasn't", () => {
    const refs = favoriteRefs([
      { kind: "song", ref: "newer" },
      { kind: "song", ref: "gone" },
      { kind: "song", ref: "older" },
      { kind: "show", ref: "s" },
      { kind: "episode", ref: 9 },
      { kind: "episode", ref: 2 },
    ]);
    const lists = favoriteLists(refs, {
      ...nothing,
      songs: [song("older"), song("newer")],
      shows: [show("s")],
      episodes: [episode(2), episode(9)],
    });
    expect(lists.songs.map((found) => found.slug)).toEqual(["newer", "older"]);
    expect(lists.shows.map((found) => found.slug)).toEqual(["s"]);
    expect(lists.episodes.map((found) => found.id)).toEqual([9, 2]);
  });

  it("lists an artist that aired once as an artist, and one that only played live as its band", () => {
    const refs = favoriteRefs([
      { kind: "artist", ref: "the-sample-band" },
      { kind: "artist", ref: "nick-cave-the-bad-seeds" },
      { kind: "artist", ref: "gone" },
    ]);
    const lists = favoriteLists(refs, {
      ...nothing,
      artists: [artist("nick-cave-the-bad-seeds")],
      bands: [
        band(5, "the-sample-band"),
        band(1, "nick-cave-the-bad-seeds"),
        band(2, "the-sample-band"),
        band(3, "other"),
      ],
    });
    expect(lists.artists.map((found) => found.slug)).toEqual(["nick-cave-the-bad-seeds"]);
    expect(lists.bands.map((found) => found.id)).toEqual([2]);
  });
});
