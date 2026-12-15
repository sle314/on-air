import { sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import { airDate, creditedArtists, SONG_COLUMNS, type SongSummary } from "./sql";

export interface Artist {
  id: number;
  name: string;
  nameKey: string;
  plays: number;
  songs: number;
  episodes: number;
  firstAired: string;
  lastAired: string;
}

/** An artist the site credits with at least one airing; others have no page. */
export async function getArtist(id: number): Promise<Artist | undefined> {
  "use cache";
  cacheLoadedData();
  const [artist] = await rows<Artist>(sql`
    with ${creditedArtists}
    select
        ar.id::int, ar.name, ar.name_key as "nameKey",
        count(*)::int as plays,
        count(distinct a.recording)::int as songs,
        count(distinct a.episode_id)::int as episodes,
        min(${airDate("e")})::text as "firstAired",
        max(${airDate("e")})::text as "lastAired"
    from artists ar
    join credited c on c.artist_id = ar.id
    join airings a on a.recording = c.recording
    join episodes e on e.id = a.episode_id
    where ar.id = ${id}
    group by ar.id, ar.name, ar.name_key`);
  return artist;
}

export interface ArtistSong extends SongSummary {
  plays: number;
  lastAired: string;
}

export async function artistSongs(artistId: number): Promise<ArtistSong[]> {
  "use cache";
  cacheLoadedData();
  return rows<ArtistSong>(sql`
    with ${creditedArtists}
    select
        ${SONG_COLUMNS},
        count(*)::int as plays,
        max(${airDate("e")})::text as "lastAired"
    from credited c
    join recordings r on r.recording = c.recording
    join tracks display on display.id = r.track_id
    join airings a on a.recording = c.recording
    join episodes e on e.id = a.episode_id
    where c.artist_id = ${artistId}
    group by r.recording, r.track_id, r.title, r.artist, display.song_key, r.cover_url
    order by plays desc, "lastAired" desc, r.title, r.track_id`);
}
