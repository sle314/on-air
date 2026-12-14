import { sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import { airDate, creditedArtists } from "./sql";

export interface TopRecording {
  trackId: number;
  title: string;
  artist: string;
  songKey: string;
  coverUrl: string | null;
  airings: number;
  episodes: number;
  lastAired: string;
}

export interface TopArtist {
  id: number;
  name: string;
  nameKey: string;
  airings: number;
  songs: number;
}

/** A show's most aired recordings, counting incomplete episodes too. */
export async function topRecordings(showId: number, limit = 10): Promise<TopRecording[]> {
  "use cache";
  cacheLoadedData();
  return rows<TopRecording>(sql`
    select
        r.track_id::int as "trackId", r.title, r.artist, t.song_key as "songKey",
        r.cover_url as "coverUrl",
        count(*)::int as airings,
        count(distinct a.episode_id)::int as episodes,
        max(${airDate("e")})::text as "lastAired"
    from airings a
    join episodes e on e.id = a.episode_id
    join recordings r on r.recording = a.recording
    join tracks t on t.id = r.track_id
    where e.show_id = ${showId}
    group by r.track_id, r.title, r.artist, t.song_key, r.cover_url
    order by airings desc, "lastAired" desc, r.title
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
        count(*)::int as airings,
        count(distinct a.recording)::int as songs
    from airings a
    join episodes e on e.id = a.episode_id
    join credited c on c.recording = a.recording
    join artists ar on ar.id = c.artist_id
    where e.show_id = ${showId}
    group by ar.id, ar.name, ar.name_key
    order by airings desc, ar.name
    limit ${limit}`);
}
