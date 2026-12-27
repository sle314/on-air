import { nameKey } from "@/search/fold";

/** The "<id>-<slug>" route segment naming a record, before percent-encoding. */
export const episodeRef = (id: number, airDate: string) => ref(id, airDate);

function ref(id: number, slug: string): string {
  return slug ? `${id}-${slug}` : String(id);
}

export const LIVE_PATH = "/live";
export const STATS_PATH = "/stats";
export const LIVE_STATS_PATH = "/stats/live";
/** The two views of a show's or band's stats. */
export type StatsTab = "highlights" | "played";
export const SHOWS_PATH = "/shows";
export const EPISODES_PATH = "/episodes";
export const showPath = (slug: string) => `${SHOWS_PATH}/${encodeURIComponent(slug)}`;
type ShowSection = "songs" | "artists" | "episodes" | "highlights";
export const showSectionPath = (slug: string, section: ShowSection) =>
  `${showPath(slug)}/${section}`;
const statsTabPath = (highlights: string, tab: StatsTab) =>
  tab === "played" ? `${highlights}/played` : highlights;
export const showStatsPath = (slug: string, tab: StatsTab) =>
  statsTabPath(showSectionPath(slug, "highlights"), tab);
export const episodePath = (id: number, airDate: string) =>
  `${EPISODES_PATH}/${encodeURIComponent(episodeRef(id, airDate))}`;
export const songPath = (slug: string) => `/songs/${encodeURIComponent(slug)}`;
export const artistPath = (slug: string) => `/artists/${encodeURIComponent(slug)}`;
export const artistRadioPath = (slug: string) => `${artistPath(slug)}/radio`;
export const artistSongsPath = (slug: string) => `${artistPath(slug)}/songs`;
export const artistConcertsPath = (slug: string) => `${artistPath(slug)}/concerts`;
export const artistHighlightsPath = (slug: string) => `${artistPath(slug)}/highlights`;
export const artistStatsPath = (slug: string, tab: StatsTab) =>
  statsTabPath(artistHighlightsPath(slug), tab);
/** The address parameter opening a song's page at how one band played it live. */
export const SONG_BAND_PARAM = "band";
/** A song's page, open at how one band played it live. */
export const bandSongPath = (artistSlug: string, songSlug: string) =>
  `${songPath(songSlug)}?${new URLSearchParams({ [SONG_BAND_PARAM]: artistSlug })}`;
const livePath = (artistSlug: string) => `${artistPath(artistSlug)}/live`;
/** A concert's segment: its id, date and city, so the address reads as the concert. */
export const concertRef = (id: number, date: string, city: string | null) =>
  ref(id, [date, nameKey(city ?? "").replaceAll(" ", "-")].filter(Boolean).join("-"));
export const concertPath = (artistSlug: string, id: number, date: string, city: string | null) =>
  `${livePath(artistSlug)}/${encodeURIComponent(concertRef(id, date, city))}`;
export const searchPath = (query: string) => `/search?q=${encodeURIComponent(query)}`;

/** A page's search parameters, as Next.js gives them. */
export type SearchParams = Record<string, string | string[] | undefined>;

/** Search parameters as a page gets them, from those of a request's address. */
export function searchParamsOf(search: URLSearchParams): SearchParams {
  const raw: SearchParams = {};
  for (const name of new Set(search.keys())) raw[name] = search.getAll(name);
  return raw;
}

/** Search parameters back as an address's query, as `searchParamsOf` took them. */
export function queryOf(raw: SearchParams): URLSearchParams {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(raw)) {
    for (const one of [value ?? []].flat()) query.append(name, one);
  }
  return query;
}

/** The first value an address gives a parameter, or null. */
export function firstParam(raw: SearchParams, name: string): string | null {
  const value = raw[name];
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

/** `base` with a query string, and bare when the query is empty. */
export function withQuery(base: string, query: URLSearchParams | string): string {
  const search = query.toString();
  return search ? `${base}?${search}` : base;
}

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

/** A bare positive id, as in a page address but without its slug. */
export function plainId(text: string): number | null {
  const ref = parseRef(text);
  return ref && !ref.slug ? ref.id : null;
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
