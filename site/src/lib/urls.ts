/** A readable slug from a stored folded key ("nick cave the bad seeds", "artist|title"): the
 * site never folds names itself, so a slug always maps back to its key. */
export function slugFromKey(key: string): string {
  return key
    .split(/[\s|]+/)
    .filter(Boolean)
    .join("-");
}

function ref(id: number, slug: string): string {
  return slug ? `${id}-${encodeURIComponent(slug)}` : String(id);
}

export const showPath = (slug: string) => `/shows/${encodeURIComponent(slug)}`;
export const showEpisodesPath = (slug: string) => `${showPath(slug)}/episodes`;
export const episodePath = (id: number, airDate: string) => `/episodes/${ref(id, airDate)}`;
export const songPath = (trackId: number, songKey: string) =>
  `/songs/${ref(trackId, slugFromKey(songKey))}`;
export const artistPath = (id: number, nameKey: string) =>
  `/artists/${ref(id, slugFromKey(nameKey))}`;

export interface Ref {
  id: number;
  slug: string;
}

// Ids are bigints in the database but stay below 2^53 here, so 15 digits is plenty.
const REF = /^([1-9]\d{0,14})(?:-(.*))?$/s;

/** A path segment decoded, or as it came when it holds a stray `%`. */
export function decoded(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** The id and slug of an "<id>-<slug>" path segment, or null for anything else. Segments with
 * non-ASCII slugs can arrive still percent-encoded. */
export function parseRef(segment: string): Ref | null {
  const match = REF.exec(decoded(segment));
  return match?.[1] ? { id: Number(match[1]), slug: match[2] ?? "" } : null;
}

/** A link out to where an episode is hosted, only when it is an ordinary web address. */
export function webUrl(url: string): string | undefined {
  try {
    return ["http:", "https:"].includes(new URL(url).protocol) ? url : undefined;
  } catch {
    return undefined;
  }
}
