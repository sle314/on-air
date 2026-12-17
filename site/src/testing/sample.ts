import { getShow } from "@/show/queries";
import { query, testAdminUrl } from "@/testing/db";

/** The id of the sample data's show, `sample-show`. */
export async function sampleShowId(): Promise<number> {
  return (await getShow("sample-show"))?.id ?? 0;
}

/** Every artist's id, by name. */
export async function sampleArtistIds(): Promise<Map<string, number>> {
  const found = await query<{ id: string; name: string }>(
    testAdminUrl(),
    "select id, name from artists",
  );
  return new Map(found.map((row) => [row.name, Number(row.id)]));
}

interface Track {
  artist: string;
  title: string;
}

/** Every track's id in id order, grouped by `keyOf`: by title unless given. */
export async function sampleTrackIds(
  keyOf: (track: Track) => string = (track) => track.title,
): Promise<Map<string, number[]>> {
  const ids = new Map<string, number[]>();
  for (const row of await query<Track & { id: string }>(
    testAdminUrl(),
    "select id, artist, title from tracks order by id",
  )) {
    const key = keyOf(row);
    ids.set(key, [...(ids.get(key) ?? []), Number(row.id)]);
  }
  return ids;
}
