import { keptByCountry } from "@/list/table";
import { ARTIST_TABLE, SONG_TABLE } from "@/show/table-specs";
import { findPicked, type Picked } from "@/stats/focus";
import type { ArtistStat, SongStat } from "@/stats/queries";
import type { StatsData } from "@/stats/stats-data";

export interface HighlightsInput {
  songs: SongStat[];
  /** The songs artists are counted from: a country filter keeps artists by their own
   * country, so their songs from elsewhere still count for them. */
  artistSongs: SongStat[];
  artists: ArtistStat[];
  picked: Picked;
}

/** What the highlights read, the country filter applied where their lists apply it. */
export function highlightsInput({
  query,
  songs,
  artists,
}: Pick<StatsData, "query" | "songs" | "artists">): HighlightsInput {
  const countryArtists = keptByCountry(artists, query, ARTIST_TABLE);
  return {
    songs: keptByCountry(songs, query, SONG_TABLE),
    artistSongs: songs,
    artists: countryArtists,
    picked: findPicked(query.artist, query.song, songs, countryArtists, query),
  };
}
