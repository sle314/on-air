import { sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import { creditedArtists } from "./sql";

export interface SongMatch {
  trackId: number;
  title: string;
  artist: string;
  songKey: string;
  airings: number;
}

export interface ArtistMatch {
  id: number;
  name: string;
  nameKey: string;
  airings: number;
}

const LIMIT = 20;

// Any visitor can send a new query, so results are kept only briefly.

/** Songs whose folded "artist title" contains the folded query, most played first; any copy's
 * spelling counts, so a song is found under every name it was recognised as. */
export async function searchSongs(key: string): Promise<SongMatch[]> {
  "use cache";
  cacheLoadedData("minutes");
  return rows<SongMatch>(sql`
    select
        r.track_id::int as "trackId", r.title, r.artist, display.song_key as "songKey",
        count(*)::int as airings
    from recordings r
    join tracks display on display.id = r.track_id
    join airings a on a.recording = r.recording
    where exists (
        select from tracks copy
        where copy.recording = r.recording
          and strpos(replace(copy.song_key, '|', ' '), ${key}) > 0
    )
    group by r.track_id, r.title, r.artist, display.song_key
    order by airings desc, r.title, r.artist
    limit ${LIMIT}`);
}

/** Credited artists whose folded name contains the folded query, most played first. */
export async function searchArtists(key: string): Promise<ArtistMatch[]> {
  "use cache";
  cacheLoadedData("minutes");
  return rows<ArtistMatch>(sql`
    with ${creditedArtists}
    select ar.id::int, ar.name, ar.name_key as "nameKey", count(*)::int as airings
    from artists ar
    join credited c on c.artist_id = ar.id
    join airings a on a.recording = c.recording
    where strpos(ar.name_key, ${key}) > 0
    group by ar.id, ar.name, ar.name_key
    order by airings desc, ar.name
    limit ${LIMIT}`);
}
