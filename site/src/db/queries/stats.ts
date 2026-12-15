import { sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import { airDate, creditedArtists, SONG_COLUMNS, type SongSummary } from "./sql";

export interface ShowSong extends SongSummary {
  plays: number;
  episodes: number;
  lastAired: string;
}

export interface ShowArtist {
  id: number;
  name: string;
  nameKey: string;
  plays: number;
  songs: number;
  lastAired: string;
}

// Every row of a show at once, cached per show, so sorting, filtering and paging never
// query again.

/** Every song aired on a show, with its plays, episodes and last airing there. */
export async function showSongStats(showId: number): Promise<ShowSong[]> {
  "use cache";
  cacheLoadedData();
  return rows<ShowSong>(sql`
    select
        ${SONG_COLUMNS},
        count(*)::int as plays,
        count(distinct a.episode_id)::int as episodes,
        max(${airDate("e")})::text as "lastAired"
    from airings a
    join episodes e on e.id = a.episode_id
    join recordings r on r.recording = a.recording
    join tracks display on display.id = r.track_id
    where e.show_id = ${showId}
    group by r.recording, r.track_id, r.title, r.artist, display.song_key, r.cover_url`);
}

/** Every artist credited on a show, with their plays, songs and last airing there. */
export async function showArtistStats(showId: number): Promise<ShowArtist[]> {
  "use cache";
  cacheLoadedData();
  return rows<ShowArtist>(sql`
    with ${creditedArtists}
    select
        ar.id::int, ar.name, ar.name_key as "nameKey",
        count(*)::int as plays,
        count(distinct a.recording)::int as songs,
        max(${airDate("e")})::text as "lastAired"
    from airings a
    join episodes e on e.id = a.episode_id
    join credited c on c.recording = a.recording
    join artists ar on ar.id = c.artist_id
    where e.show_id = ${showId}
    group by ar.id, ar.name, ar.name_key`);
}
