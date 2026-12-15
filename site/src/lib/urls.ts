/** A readable slug from a stored folded key ("nick cave the bad seeds", "artist|title"): the
 * site never folds names itself, so a slug always maps back to its key. */
export function slugFromKey(key: string): string {
  return key
    .split(/[\s|]+/)
    .filter(Boolean)
    .join("-");
}

/** The "<id>-<slug>" route segment naming a record, before percent-encoding. */
export const episodeRef = (id: number, airDate: string) => ref(id, airDate);
export const songRef = (trackId: number, songKey: string) => ref(trackId, slugFromKey(songKey));
export const artistRef = (id: number, nameKey: string) => ref(id, slugFromKey(nameKey));

function ref(id: number, slug: string): string {
  return slug ? `${id}-${slug}` : String(id);
}

export const showPath = (slug: string) => `/shows/${encodeURIComponent(slug)}`;
export type ShowSection = "songs" | "artists" | "episodes";
export const showSectionPath = (slug: string, section: ShowSection) =>
  `${showPath(slug)}/${section}`;
export const episodePath = (id: number, airDate: string) =>
  `/episodes/${encodeURIComponent(episodeRef(id, airDate))}`;
export const songPath = (trackId: number, songKey: string) =>
  `/songs/${encodeURIComponent(songRef(trackId, songKey))}`;
export const artistPath = (id: number, nameKey: string) =>
  `/artists/${encodeURIComponent(artistRef(id, nameKey))}`;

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

/** An image address to load, only over https, so a page never mixes in insecure content. */
export function imageUrl(url: string | null): string | null {
  try {
    return url && new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

/** The host to name in a link's label: the service's name only for its own domain, so a
 * look-alike address is never announced as that service. */
export function hostName(href: string): string {
  const host = new URL(href).hostname.replace(/^www\./, "");
  return host === "mixcloud.com" || host.endsWith(".mixcloud.com") ? "Mixcloud" : host;
}
