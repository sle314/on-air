import { liveArtistSlugs, searchBands, searchLiveSongs } from "@/live/queries";
import { searchArtists, searchCountries, searchSongs } from "@/search/queries";
import type { searchRequest } from "@/search/search-page.helpers";

type SearchRequest = ReturnType<typeof searchRequest>;

/** What a search finds: in the radio's songs and artists, or in what bands played live; and
 * whether any band is loaded, to offer the choice. */
export async function searchResults({ key, searchable, filter, live }: SearchRequest) {
  const bandsLoaded = (await liveArtistSlugs()).length > 0;
  if (!searchable) return { kind: "none" as const, bandsLoaded };
  if (live && bandsLoaded) {
    const [songs, bands] = await Promise.all([searchLiveSongs(key), searchBands(key)]);
    return { kind: "live" as const, bandsLoaded, songs, bands };
  }
  const [songs, artists, countries] = await Promise.all([
    searchSongs(key, filter),
    searchArtists(key, filter),
    searchCountries(key),
  ]);
  return { kind: "radio" as const, bandsLoaded, songs, artists, countries };
}

export type SearchResults = Awaited<ReturnType<typeof searchResults>>;
