import type { SongSummary } from "@/db/sql";

/** A song as any list shows it, with `fields` over the defaults. */
export const songSummary = (title: string, fields: Partial<SongSummary> = {}): SongSummary => ({
  trackId: 1,
  slug: title,
  title,
  artist: "Artist",
  songKey: title,
  coverUrl: null,
  coverLogo: false,
  edition: null,
  artists: [],
  ...fields,
});
