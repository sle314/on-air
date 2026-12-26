import type { EpisodeSummary } from "@/episode/queries";
import type { ShowSummary } from "@/show/queries";

/**
 * A show with seven of its ten episodes analysed, with `fields` over the defaults. Its slug
 * has a space so tests see how it is encoded in addresses.
 */
export const showSummary = (fields: Partial<ShowSummary> = {}): ShowSummary => ({
  id: 1,
  slug: "a show",
  name: "A show",
  description: null,
  imageUrl: null,
  listed: 10,
  analysed: 7,
  incomplete: 0,
  ...fields,
});

/** An analysed hour-long episode, with `fields` over the defaults. */
export const episodeSummary = (fields: Partial<EpisodeSummary> = {}): EpisodeSummary => ({
  id: 1,
  title: "Episode",
  airDate: "2026-01-01",
  imageUrl: null,
  durationS: 3600,
  analysed: true,
  incomplete: false,
  url: "https://example.com/episode",
  ...fields,
});
