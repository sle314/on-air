import { sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import { artistRef, episodeRef, songRef } from "@/lib/urls";
import { airDate, creditedArtists } from "./sql";

interface RefParams {
  ref: string;
}

/** The build refuses an empty list, so a database not loaded yet gets one id that names
 * nothing and renders "not found". */
const orNothing = (params: RefParams[]) => (params.length > 0 ? params : [{ ref: "0" }]);

export async function episodeParams(): Promise<RefParams[]> {
  "use cache";
  cacheLoadedData();
  const episodes = await rows<{ id: number; airDate: string }>(sql`
    select e.id::int, ${airDate("e")}::text as "airDate" from episodes e`);
  return orNothing(episodes.map((e) => ({ ref: episodeRef(e.id, e.airDate) })));
}

/** Songs that have aired, by their display copy, as the site links to them. */
export async function songParams(): Promise<RefParams[]> {
  "use cache";
  cacheLoadedData();
  const songs = await rows<{ trackId: number; songKey: string }>(sql`
    select r.track_id::int as "trackId", display.song_key as "songKey"
    from recordings r
    join tracks display on display.id = r.track_id
    where exists (select from airings a where a.recording = r.recording)`);
  return orNothing(songs.map((song) => ({ ref: songRef(song.trackId, song.songKey) })));
}

/** Artists credited on an aired song: the ones with a page. */
export async function artistParams(): Promise<RefParams[]> {
  "use cache";
  cacheLoadedData();
  const artists = await rows<{ id: number; nameKey: string }>(sql`
    with ${creditedArtists}
    select distinct ar.id::int, ar.name_key as "nameKey"
    from artists ar
    join credited c on c.artist_id = ar.id
    where exists (select from airings a where a.recording = c.recording)`);
  return orNothing(artists.map((artist) => ({ ref: artistRef(artist.id, artist.nameKey) })));
}
