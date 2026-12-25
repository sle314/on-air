import { describe, expect, it } from "vitest";
import type { ArtistSummary, SongWithPlays } from "@/db/sql";
import type { EpisodeWithShow } from "@/episode/queries";
import type { BandConcert, LiveSeries } from "@/live/queries";
import { type FoundFavorites, favoriteLists, favoriteRefs } from "@/marks/my-favorites.helpers";
import type { ShowWithLastAired } from "@/show/queries";

const artist = (slug: string, lastAired = "2026-01-09"): ArtistSummary => ({
  id: slug.length,
  name: slug,
  nameKey: slug,
  slug,
  plays: 1,
  songs: 1,
  imageUrl: null,
  lastAired,
});

const band = (id: number, artistSlug: string, lastDate: string | null = null): LiveSeries => ({
  id,
  name: artistSlug,
  artistSlug,
  concerts: 1,
  known: 1,
  songs: 1,
  firstDate: null,
  lastDate,
  imageUrl: null,
  photo: null,
});

const song = (slug: string, lastAired = "2026-01-09"): SongWithPlays => ({
  trackId: slug.length,
  slug,
  title: slug,
  artist: "someone",
  songKey: slug,
  coverUrl: null,
  artists: [],
  edition: null,
  plays: 1,
  lastAired,
});

const show = (slug: string, lastAired: string | null = "2026-01-09"): ShowWithLastAired => ({
  id: slug.length,
  slug,
  name: slug,
  description: null,
  imageUrl: null,
  listed: 1,
  analysed: 1,
  incomplete: 0,
  lastAired,
});

const episode = (id: number, airDate = "2026-01-09"): EpisodeWithShow => ({
  id,
  title: `episode ${id}`,
  airDate,
  imageUrl: null,
  durationS: 60,
  analysed: true,
  incomplete: false,
  url: "https://example.com/",
  showSlug: null,
  showName: null,
});

const concert = (id: number, date = "2024-03-01"): BandConcert => ({
  id,
  date,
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
  it("lists what was found, the latest aired or played first, leaving out what wasn't", () => {
    const refs = favoriteRefs([
      { kind: "song", ref: "tied-newer" },
      { kind: "song", ref: "gone" },
      { kind: "song", ref: "older" },
      { kind: "song", ref: "tied-older" },
      { kind: "song", ref: "latest" },
      { kind: "song", ref: "live-only" },
      { kind: "song", ref: "played-since" },
      { kind: "show", ref: "quiet" },
      { kind: "show", ref: "empty" },
      { kind: "show", ref: "busy" },
      { kind: "episode", ref: 9 },
      { kind: "episode", ref: 2 },
      { kind: "concert", ref: 7 },
      { kind: "concert", ref: 3 },
    ]);
    const lists = favoriteLists(refs, {
      ...nothing,
      songs: [
        {
          ...song("older", "2025-06-01"),
          artists: [{ id: 1, name: "Queen", nameKey: "queen", slug: "queen" }],
        },
        {
          ...song("latest", "2026-03-01"),
          artists: [
            { id: 1, name: "Queen", nameKey: "queen", slug: "queen" },
            { id: 2, name: "Never aired", nameKey: "never aired", slug: "never-aired" },
          ],
        },
        song("tied-older", "2026-01-09"),
        song("tied-newer", "2026-01-09"),
        { ...song("live-only"), plays: undefined, lastAired: undefined, lastPlayed: "2025-09-01" },
        { ...song("played-since", "2021-05-01"), lastPlayed: "2026-04-01" },
      ],
      artistPages: ["queen"],
      shows: [show("busy", "2026-02-13"), show("empty", null), show("quiet", "2025-01-01")],
      episodes: [episode(2, "2026-02-06"), episode(9, "2025-11-07")],
      concerts: [concert(3, "2025-04-12"), concert(4, "2026-06-01"), concert(7, "2024-03-01")],
    });
    expect(lists.songs.map((found) => found.slug)).toEqual([
      "played-since",
      "latest",
      "tied-newer",
      "tied-older",
      "live-only",
      "older",
    ]);
    // A credit naming someone with no page stays text, so no name is lost.
    expect(lists.songs.map((found) => found.artists.map((artist) => artist.slug))).toEqual([
      [],
      [],
      [],
      [],
      [],
      ["queen"],
    ]);
    expect(lists.shows.map((found) => found.slug)).toEqual(["busy", "quiet", "empty"]);
    expect(lists.episodes.map((found) => found.id)).toEqual([2, 9]);
    expect(lists.concerts.map((found) => found.id)).toEqual([3, 7]);
  });

  it("lists each artist once, by its latest date: as an artist if it aired, else as its band", () => {
    const refs = favoriteRefs([
      { kind: "artist", ref: "the-sample-band" },
      { kind: "artist", ref: "nick-cave-the-bad-seeds" },
      { kind: "artist", ref: "gone" },
      { kind: "artist", ref: "queen" },
    ]);
    const lists = favoriteLists(refs, {
      ...nothing,
      artists: [artist("nick-cave-the-bad-seeds", "2026-02-13"), artist("queen", "2026-03-01")],
      bands: [
        band(5, "the-sample-band", "2026-04-01"),
        band(1, "nick-cave-the-bad-seeds", "2026-01-01"),
        band(2, "the-sample-band", "2025-04-12"),
        band(3, "other"),
        band(4, "nick-cave-the-bad-seeds", "2026-05-01"),
      ],
    });
    // An aired artist counts the latest concert of any of its series; a band only lists, and
    // sorts by, its lowest id's, as its page shows.
    expect(lists.artists).toEqual([
      {
        kind: "artist",
        artist: artist("nick-cave-the-bad-seeds", "2026-02-13"),
        lastPlayed: "2026-05-01",
      },
      { kind: "artist", artist: artist("queen", "2026-03-01") },
      { kind: "band", band: band(2, "the-sample-band", "2025-04-12") },
    ]);
  });
});
