import { sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import { airDate, creditedArtists, SONG_COLUMNS, type SongSummary } from "./sql";

export interface TopRecording extends SongSummary {
  plays: number;
  episodes: number;
  lastAired: string;
}

export interface TopArtist {
  id: number;
  name: string;
  nameKey: string;
  plays: number;
  songs: number;
}

/** A show's most aired recordings, counting incomplete episodes too. */
export async function topRecordings(showId: number, limit = 10): Promise<TopRecording[]> {
  "use cache";
  cacheLoadedData();
  return rows<TopRecording>(sql`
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
    group by r.recording, r.track_id, r.title, r.artist, display.song_key, r.cover_url
    order by plays desc, "lastAired" desc, r.title, r.track_id
    limit ${limit}`);
}

/** A show's most aired artists: each airing counts once for every artist it credits. */
export async function topArtists(showId: number, limit = 10): Promise<TopArtist[]> {
  "use cache";
  cacheLoadedData();
  return rows<TopArtist>(sql`
    with ${creditedArtists}
    select
        ar.id::int, ar.name, ar.name_key as "nameKey",
        count(*)::int as plays,
        count(distinct a.recording)::int as songs
    from airings a
    join episodes e on e.id = a.episode_id
    join credited c on c.recording = a.recording
    join artists ar on ar.id = c.artist_id
    where e.show_id = ${showId}
    group by ar.id, ar.name, ar.name_key
    order by plays desc, ar.name, ar.id
    limit ${limit}`);
}
