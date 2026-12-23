import { showEpisodeList } from "@/episode/queries";
import { getShow } from "@/show/queries";
import { query, testAdminUrl } from "@/testing/db";

/** Looks a key up, throwing for one the sample data lacks: a fallback id such as 0 would
 * turn a renamed fixture into a test that quietly checks "not found" instead. */
export type Lookup<T> = (key: string) => T;

function strict<T>(found: Map<string, T>, what: string): Lookup<T> {
  return (key) => {
    const value = found.get(key);
    if (value === undefined) throw new Error(`no ${what} "${key}" in the sample data`);
    return value;
  };
}

/** A lookup to assign in `beforeAll`, failing if a test runs before it is. */
export function notLoaded<T>(): Lookup<T> {
  return () => {
    throw new Error("the sample data's ids are not looked up yet");
  };
}

/** The id of a show of the sample data: `sample-show` unless named. */
export async function sampleShowId(slug = "sample-show"): Promise<number> {
  const show = await getShow(slug);
  if (!show) throw new Error(`no show "${slug}" in the sample data`);
  return show.id;
}

/** Every artist's id, by slug: names repeat ("Queen" and "Queen"), slugs don't. */
export async function sampleArtistIds(): Promise<Lookup<number>> {
  const found = await query<{ id: string; slug: string }>(
    testAdminUrl(),
    "select id, slug from artists",
  );
  return strict(new Map(found.map((row) => [row.slug, Number(row.id)])), "artist");
}

/** The id of each episode of the sample show, by air date ("2026-01-09"). */
export async function sampleEpisodeIds(showId: number): Promise<Lookup<number>> {
  const episodes = await showEpisodeList(showId);
  return strict(new Map(episodes.map((episode) => [episode.airDate, episode.id])), "episode");
}

interface Track {
  artist: string;
  title: string;
}

/** Every track's id in id order, grouped by `keyOf`: by title unless given. */
export async function sampleTrackIds(
  keyOf: (track: Track) => string = (track) => track.title,
): Promise<Lookup<number[]>> {
  const ids = new Map<string, number[]>();
  for (const row of await query<Track & { id: string }>(
    testAdminUrl(),
    "select id, artist, title from tracks order by id",
  )) {
    const key = keyOf(row);
    ids.set(key, [...(ids.get(key) ?? []), Number(row.id)]);
  }
  return strict(ids, "track");
}

/** The id of the sample data's only episode outside any show, a guest mix. */
export async function sampleGuestMixId(): Promise<number> {
  const [found] = await query<{ id: string }>(
    testAdminUrl(),
    "select id from radio_events where series_id is null",
  );
  if (!found) throw new Error("no guest mix in the sample data");
  return Number(found.id);
}
