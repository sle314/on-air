import type { StatsScope } from "@/db/scope";
import type { NodeKind } from "@/list/rows";
import type { SearchParams } from "@/list/table";
import { parseRef } from "@/shared/urls";
import type { SongFilter } from "@/stats/song-filter";
import { parseStatsQuery } from "@/stats/stats-query";

/** What an opened row's children are kept to: the episodes its list counts and, on the stats
 * page, the songs its filters keep, so a row and what it opens to agree. */
export type ChildScope = StatsScope & Partial<SongFilter>;

export interface ChildRequest {
  kind: NodeKind;
  id: number;
  scope?: ChildScope;
}

const KINDS: readonly NodeKind[] = ["artist", "song", "episode"];

/** The request a children address names, or null when it names none. */
export function parseChildRequest(
  kind: string,
  id: string,
  search: URLSearchParams,
): ChildRequest | null {
  const node = KINDS.find((known) => known === kind);
  const nodeId = plainId(id);
  const show = search.get("show");
  const showId = show === null ? undefined : plainId(show);
  if (!node || nodeId === null || showId === null) return null;
  const scope = scopeOf(search, showId);
  return scope ? { kind: node, id: nodeId, scope } : { kind: node, id: nodeId };
}

/** The address part naming a scope, empty for none. */
export function scopeSearch(scope: ChildScope | undefined): string {
  if (!scope) return "";
  const search = new URLSearchParams();
  if (scope.show !== undefined) search.set("show", String(scope.show));
  if (scope.from) search.set("from", scope.from);
  if (scope.to) search.set("to", scope.to);
  for (const episode of scope.episodes ?? []) search.append("e", String(episode));
  for (const genre of scope.genres ?? []) search.append("genre", genre);
  if (scope.releasedFrom != null) search.set("rfrom", String(scope.releasedFrom));
  if (scope.releasedTo != null) search.set("rto", String(scope.releasedTo));
  return search.toString();
}

function scopeOf(search: URLSearchParams, show: number | undefined): ChildScope | undefined {
  const raw: SearchParams = {};
  for (const name of new Set(search.keys())) raw[name] = search.getAll(name);
  const query = parseStatsQuery(raw);
  const scope: ChildScope = {
    ...(show !== undefined && { show }),
    ...(query.from && { from: query.from }),
    ...(query.to && { to: query.to }),
    ...(query.episodes && { episodes: query.episodes }),
    ...(query.genres.length > 0 && { genres: query.genres }),
    ...(query.releasedFrom !== null && { releasedFrom: query.releasedFrom }),
    ...(query.releasedTo !== null && { releasedTo: query.releasedTo }),
  };
  return Object.keys(scope).length > 0 ? scope : undefined;
}

/** A bare positive id, as in a page address but without its slug. */
function plainId(text: string): number | null {
  const ref = parseRef(text);
  return ref && !ref.slug ? ref.id : null;
}
