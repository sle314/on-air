import { type CountryFilter, parseCountries } from "@/countries/filter";
import type { PickedSongs, SongFilter } from "@/db/scope";
import { parseDateRange } from "@/shared/date-range";
import {
  type SearchParams,
  STATS_PATH,
  type StatsTab,
  showStatsPath,
  withQuery,
} from "@/shared/urls";

/** What the stats page counts, and the countries its lists keep, as its address gives them. */
export interface StatsQuery extends CountryFilter, SongFilter {
  show: string | null;
  from: string | null;
  to: string | null;
  /** Picked episode ids, or null when the whole range counts. */
  episodes: number[] | null;
  /** The artist whose highlights to show, by name; with a song, the song's artist. */
  artist: string | null;
  /** The song whose highlights to show, as "Title – Artist". */
  song: string | null;
  /** Which artist of that name, when several share it; ignored once the name changes. */
  artistId: number | null;
  /** Which recording of that label, when several share it; ignored once the label changes. */
  recording: string | null;
}

/** Longer than any artist, song or genre name, or a search for one; anything longer is cut,
 * never an error. */
const MAX_NAME_LENGTH = 200;

const MAX_PICKED = 500;

/** More genres than anyone ticks; past it the rest are dropped. */
const MAX_NAMED = 100;

const values = (raw: SearchParams, name: string) =>
  [raw[name]].flat().filter((value): value is string => value !== undefined && value !== "");

export function parseStatsQuery(raw: SearchParams): StatsQuery {
  let releasedFrom = year(values(raw, "rfrom")[0]);
  let releasedTo = year(values(raw, "rto")[0]);
  if (releasedFrom !== null && releasedTo !== null && releasedFrom > releasedTo) {
    [releasedFrom, releasedTo] = [releasedTo, releasedFrom];
  }
  const { from, to } = parseDateRange(raw);
  const picked = values(raw, "e")
    .filter((value) => /^[1-9]\d{0,17}$/.test(value))
    .map(Number)
    .filter(Number.isSafeInteger);
  return {
    show: values(raw, "show")[0] ?? null,
    from,
    to,
    episodes:
      picked.length > 0 ? [...new Set(picked)].slice(0, MAX_PICKED).sort((a, b) => a - b) : null,
    artist: focusOf(raw, "artist"),
    song: focusOf(raw, "song"),
    artistId: id(values(raw, "aid")[0]),
    recording: focusOf(raw, "recording"),
    search: focusOf(raw, "q"),
    genres: named(raw, "genre"),
    releasedFrom,
    releasedTo,
    ...parseCountries(raw),
  };
}

export const STATS_TABS = ["highlights", "played"] as const satisfies readonly StatsTab[];
export type { StatsTab };

/** Which episodes and songs count, as the stats page and an opened row's children both name
 * them: the show by slug on the page, by id for children. */
export interface ScopeFields extends Partial<SongFilter>, PickedSongs {
  show?: string | number | null;
  from?: string | null;
  to?: string | null;
  episodes?: readonly number[] | null;
  tour?: number;
}

/** The address fields naming a scope, leaving out what isn't set. */
export function scopeParams(scope: ScopeFields): URLSearchParams {
  const search = new URLSearchParams();
  if (scope.show) search.set("show", String(scope.show));
  if (scope.from) search.set("from", scope.from);
  if (scope.to) search.set("to", scope.to);
  for (const id of scope.episodes ?? []) search.append("e", String(id));
  if (scope.tour !== undefined) search.set("tour", String(scope.tour));
  if (scope.search) search.set("q", scope.search);
  for (const genre of scope.genres ?? []) search.append("genre", genre);
  if (scope.releasedFrom != null) search.set("rfrom", String(scope.releasedFrom));
  if (scope.releasedTo != null) search.set("rto", String(scope.releasedTo));
  if (scope.creditedWith !== undefined) search.set("with", String(scope.creditedWith));
  if (scope.track !== undefined) search.set("track", String(scope.track));
  return search;
}

/** Where a page's filter links go for a changed query. */
export type StatsHref = (query: Partial<StatsQuery>) => string;

/** The show's stats tab for a query, leaving out what isn't set; with no show, the page that
 * picks one. */
export function statsHref(query: Partial<StatsQuery>, tab: StatsTab = "highlights"): string {
  if (!query.show) return STATS_PATH;
  return withQuery(showStatsPath(query.show, tab), statsParams({ ...query, show: null }));
}

/** The address fields of a stats query, leaving out what isn't set. */
export function statsParams(query: Partial<StatsQuery>): URLSearchParams {
  const search = scopeParams(query);
  for (const code of query.countries ?? []) search.append("country", code);
  if (query.except && query.countries?.length) search.set("except", "1");
  if (query.artist) search.set("artist", query.artist);
  if (query.song) search.set("song", query.song);
  if (query.artist && query.artistId) search.set("aid", String(query.artistId));
  if (query.song && query.recording) search.set("recording", query.recording);
  return search;
}

const focusOf = (raw: SearchParams, name: string) =>
  values(raw, name)[0]?.trim().slice(0, MAX_NAME_LENGTH) || null;

const named = (raw: SearchParams, name: string) =>
  [...new Set(values(raw, name).map((value) => value.trim().slice(0, MAX_NAME_LENGTH)))]
    .filter((value) => value !== "")
    .slice(0, MAX_NAMED)
    .sort();

function id(value: string | undefined): number | null {
  return value && /^[1-9]\d{0,15}$/.test(value) ? Number(value) : null;
}

function year(value: string | undefined): number | null {
  return value && /^\d{4}$/.test(value) ? Number(value) : null;
}
