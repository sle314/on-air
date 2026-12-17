import { type CountryFilter, parseCountries, type SearchParams } from "@/list/table";
import type { SongFilter } from "@/stats/song-filter";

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
}

/** Longer than any artist, song or genre name; anything longer is cut, never an error. */
const MAX_NAME_LENGTH = 200;

const MAX_PICKED = 500;

/** More genres than anyone ticks; past it the rest are dropped. */
const MAX_NAMED = 100;

const values = (raw: SearchParams, name: string) =>
  [raw[name]].flat().filter((value): value is string => value !== undefined && value !== "");

function day(value: string | undefined): string | null {
  // Year 0000 is a valid JS date but Postgres refuses it.
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : null;
}

export function parseStatsQuery(raw: SearchParams): StatsQuery {
  let releasedFrom = year(values(raw, "rfrom")[0]);
  let releasedTo = year(values(raw, "rto")[0]);
  if (releasedFrom !== null && releasedTo !== null && releasedFrom > releasedTo) {
    [releasedFrom, releasedTo] = [releasedTo, releasedFrom];
  }
  let from = day(values(raw, "from")[0]);
  let to = day(values(raw, "to")[0]);
  if (from && to && from > to) [from, to] = [to, from];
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
    genres: named(raw, "genre"),
    releasedFrom,
    releasedTo,
    ...parseCountries(raw),
  };
}

export const STATS_TABS = ["played", "highlights"] as const;
export type StatsTab = (typeof STATS_TABS)[number];

export const STATS_PATHS: Record<StatsTab, string> = {
  played: "/stats",
  highlights: "/stats/highlights",
};

/** A stats tab's address for a query, leaving out what isn't set. */
export function statsHref(query: Partial<StatsQuery>, tab: StatsTab = "played"): string {
  const search = new URLSearchParams();
  if (query.show) search.set("show", query.show);
  if (query.from) search.set("from", query.from);
  if (query.to) search.set("to", query.to);
  for (const id of query.episodes ?? []) search.append("e", String(id));
  for (const code of query.countries ?? []) search.append("country", code);
  if (query.except && query.countries?.length) search.set("except", "1");
  for (const genre of query.genres ?? []) search.append("genre", genre);
  if (query.releasedFrom != null) search.set("rfrom", String(query.releasedFrom));
  if (query.releasedTo != null) search.set("rto", String(query.releasedTo));
  if (tab === "highlights") {
    if (query.artist) search.set("artist", query.artist);
    if (query.song) search.set("song", query.song);
  }
  const text = search.toString();
  return text ? `${STATS_PATHS[tab]}?${text}` : STATS_PATHS[tab];
}

const focusOf = (raw: SearchParams, name: string) =>
  values(raw, name)[0]?.trim().slice(0, MAX_NAME_LENGTH) || null;

const named = (raw: SearchParams, name: string) =>
  [...new Set(values(raw, name).map((value) => value.trim().slice(0, MAX_NAME_LENGTH)))]
    .filter((value) => value !== "")
    .slice(0, MAX_NAMED)
    .sort();

function year(value: string | undefined): number | null {
  return value && /^\d{4}$/.test(value) ? Number(value) : null;
}
