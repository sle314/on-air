import { describe, expect, it } from "vitest";
import type { ArtistSummary, SongWithPlays } from "@/db/sql";
import type { EpisodeWithShow } from "@/episode/queries";
import type { BandConcert, LiveSeries } from "@/live/queries";
import { type FoundFavorites, favoriteLists, favoriteRefs } from "@/marks/my-favorites.helpers";
import type { ShowSummary } from "@/show/queries";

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

const concert = (id: number): BandConcert => ({
  id,
  date: "2024-03-01",
  dayOrder: 0,
  venue: null,
  city: null,
  country: null,
  cityId: null,
  tour: null,
  songs: 0,
  seriesId: 1,
  bandName: "The Sample Band",
  artistSlug: "the-sample-band",
  imageUrl: null,
});

const nothing: FoundFavorites = {
  songs: [],
  artists: [],
  shows: [],
  episodes: [],
  concerts: [],
  bands: [],
  artistPages: [],
};

describe("favoriteLists", () => {
  it("lists what was found in the favorites' order, leaving out what wasn't", () => {
    const refs = favoriteRefs([
      { kind: "song", ref: "newer" },
      { kind: "song", ref: "gone" },
      { kind: "song", ref: "older" },
      { kind: "show", ref: "s" },
      { kind: "episode", ref: 9 },
      { kind: "episode", ref: 2 },
      { kind: "concert", ref: 7 },
    ]);
    const lists = favoriteLists(refs, {
      ...nothing,
      songs: [
        { ...song("older"), artists: [{ id: 1, name: "Queen", nameKey: "queen", slug: "queen" }] },
        {
          ...song("newer"),
          artists: [
            { id: 1, name: "Queen", nameKey: "queen", slug: "queen" },
            { id: 2, name: "Never aired", nameKey: "never aired", slug: "never-aired" },
          ],
        },
      ],
      artistPages: ["queen"],
      shows: [show("s")],
      episodes: [episode(2), episode(9)],
      concerts: [concert(3), concert(7)],
    });
    expect(lists.songs.map((found) => found.slug)).toEqual(["newer", "older"]);
    // A credit naming someone with no page stays text, so no name is lost.
    expect(lists.songs.map((found) => found.artists.map((artist) => artist.slug))).toEqual([
      [],
      ["queen"],
    ]);
    expect(lists.shows.map((found) => found.slug)).toEqual(["s"]);
    expect(lists.episodes.map((found) => found.id)).toEqual([9, 2]);
    expect(lists.concerts.map((found) => found.id)).toEqual([7]);
  });

  it("lists each artist once in the order favorited: as an artist if it aired, else as its band", () => {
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
    expect(lists.artists).toEqual([
      { kind: "band", band: band(2, "the-sample-band") },
      { kind: "artist", artist: artist("nick-cave-the-bad-seeds") },
    ]);
  });
});
