import { liveArtistSlugs, searchBands, searchLiveSongs } from "@/live/queries";
import { searchArtists, searchCountries, searchSongs } from "@/search/queries";
import type { searchRequest } from "@/search/search-page.helpers";

type SearchRequest = ReturnType<typeof searchRequest>;

async function liveMatches(key: string) {
  const [songs, bands] = await Promise.all([searchLiveSongs(key), searchBands(key)]);
  return { songs, bands };
}

async function radioMatches(key: string, filter: SearchRequest["filter"]) {
  const [songs, artists, countries] = await Promise.all([
    searchSongs(key, filter),
    searchArtists(key, filter),
    searchCountries(key),
  ]);
  return { songs, artists, countries };
}

/** What a search finds in what bands played live and in the radio's songs and artists, or in
 * the one asked for; and whether any band is loaded, to offer the choice. */
export async function searchResults({ key, searchable, filter, source }: SearchRequest) {
  const bandsLoaded = (await liveArtistSlugs()).length > 0;
  if (!searchable) return { kind: "none" as const, bandsLoaded };
  const [live, radio] = await Promise.all([
    bandsLoaded && source !== "radio" ? liveMatches(key) : null,
    !bandsLoaded || source !== "live" ? radioMatches(key, filter) : null,
  ]);
  return { kind: "found" as const, bandsLoaded, live, radio };
}

export type SearchResults = Awaited<ReturnType<typeof searchResults>>;
