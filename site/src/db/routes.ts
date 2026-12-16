import { sql } from "drizzle-orm";
import { cacheLoadedData } from "@/db/cache";
import { rows } from "@/db/client";
import { episodeRef } from "@/shared/urls";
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

/** Songs that have aired. */
export async function songParams(): Promise<RefParams[]> {
  "use cache";
  cacheLoadedData();
  const songs = await rows<{ slug: string }>(sql`
    select s.slug from recording_slugs s
    where exists (select from airings a where a.recording = s.recording)`);
  return orNothing(songs.map((song) => ({ ref: song.slug })));
}

/** Artists credited on an aired song: the ones with a page. */
export async function artistParams(): Promise<RefParams[]> {
  "use cache";
  cacheLoadedData();
  const artists = await rows<{ slug: string }>(sql`
    with ${creditedArtists}
    select distinct ar.slug
    from artists ar
    join credited c on c.artist_id = ar.id
    where exists (select from airings a where a.recording = c.recording)`);
  return orNothing(artists.map((artist) => ({ ref: artist.slug })));
}
