import type { BandAlbum, BandConcert, ConcertSummary, LiveSeries } from "@/live/queries";

/** A band's concerts, none loaded yet, with `fields` over the defaults. */
export const liveSeries = (fields: Partial<LiveSeries> = {}): LiveSeries => ({
  id: 4,
  name: "The Band",
  artistSlug: "the-band",
  concerts: 0,
  known: 0,
  songs: 0,
  firstDate: null,
  lastDate: null,
  imageUrl: null,
  imageLogo: false,
  photo: null,
  ...fields,
});

/** A studio album with no songs and no date, with `fields` over the defaults. */
export const bandAlbum = (fields: Partial<BandAlbum> = {}): BandAlbum => ({
  id: 1,
  title: "Album",
  kind: "album",
  released: null,
  songs: [],
  ...fields,
});

/** A concert with no known songs, in no tour, with `fields` over the defaults. */
export const concertSummary = (fields: Partial<ConcertSummary> = {}): ConcertSummary => ({
  id: 1,
  date: "2025-01-01",
  dayOrder: 0,
  venue: null,
  city: null,
  country: null,
  cityId: null,
  tour: null,
  songs: 0,
  ...fields,
});

/** A concert of `liveSeries()`'s band, with `fields` over the defaults. */
export const bandConcert = (fields: Partial<BandConcert> = {}): BandConcert => ({
  ...concertSummary(),
  seriesId: 4,
  bandName: "The Band",
  artistSlug: "the-band",
  imageUrl: null,
  imageLogo: false,
  ...fields,
});
