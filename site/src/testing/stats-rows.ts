import type { ShowArtist, ShowSong } from "@/stats/queries";

/** A song row of a show's stats, aired once, with `fields` over the defaults. */
export const showSong = (title: string, fields: Partial<ShowSong> = {}): ShowSong => ({
  recording: title,
  trackId: 1,
  slug: title,
  title,
  artist: "Artist",
  songKey: title,
  coverUrl: null,
  artists: [],
  countries: [],
  plays: 1,
  episodes: 1,
  firstAired: "2026-01-01",
  lastAired: "2026-01-01",
  firstReleased: null,
  genre: null,
  label: null,
  ...fields,
});

/** An artist row of a show's stats, aired once, with `fields` over the defaults. */
export const showArtist = (name: string, fields: Partial<ShowArtist> = {}): ShowArtist => ({
  id: 1,
  name,
  nameKey: name,
  slug: name,
  countries: [],
  plays: 1,
  songs: 1,
  lastAired: "2026-01-01",
  imageUrl: null,
  ...fields,
});
