import { countedScope } from "@/stats/counted-scope";
import {
  type ArtistStat,
  artistStats,
  type ScopeEpisode,
  type SongStat,
  type StatsScope,
  songStats,
} from "@/stats/queries";
import { artistsOfSongs, filtersSongs, keptSongs } from "@/stats/song-filter";
import type { StatsQuery } from "@/stats/stats-query";

/** A stats query resolved against the show's episodes. */
export interface QueryScope {
  /** The query, without the picked episodes its range leaves out. */
  query: StatsQuery;
  inRange: ScopeEpisode[];
  counted: StatsScope;
}

export interface StatsData extends QueryScope {
  countedEpisodes: number;
  /** Every song of the scope, before the genre and release filters. */
  scopeSongs: SongStat[];
  /** Every artist of the scope, counted before the genre and release filters. */
  scopeArtists: ArtistStat[];
  /** The songs the genre and release filters keep; the country filter is applied per list. */
  songs: SongStat[];
  artists: ArtistStat[];
}

/** The episodes a show's stats count for a query. */
export async function loadScope(show: number, parsed: StatsQuery): Promise<QueryScope> {
  const { inRange, episodes, counted } = await countedScope(
    show,
    parsed.from ?? undefined,
    parsed.to ?? undefined,
    parsed.episodes,
  );
  return { query: { ...parsed, episodes }, inRange, counted };
}

/** What every stats tab counts in a scope, the song filters applied. */
export async function loadStats(scope: QueryScope): Promise<StatsData> {
  const { query, inRange, counted } = scope;
  const [scopeSongs, scopeArtists] =
    inRange.length === 0 ? [[], []] : await Promise.all([songStats(counted), artistStats(counted)]);
  const songs = keptSongs(scopeSongs, query);
  return {
    ...scope,
    countedEpisodes: query.episodes?.length ?? inRange.length,
    scopeSongs,
    scopeArtists,
    songs,
    artists: filtersSongs(query) ? artistsOfSongs(songs, scopeArtists) : scopeArtists,
  };
}
