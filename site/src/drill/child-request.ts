import type { ChildScope } from "@/db/scope";
import type { ListRow, NodeKind } from "@/list/rows";
import { plainId, searchParamsOf, withQuery } from "@/shared/urls";
import { parseStatsQuery, scopeParams } from "@/stats/stats-query";

export interface ChildRequest {
  kind: NodeKind;
  id: number;
  scope: ChildScope;
}

const KINDS: readonly NodeKind[] = ["artist", "song", "episode", "concert"];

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
  // Dates, picked episodes and a tour are snapped to their series' events, so they need one.
  const narrowed =
    scope.from !== undefined ||
    scope.to !== undefined ||
    scope.episodes !== undefined ||
    scope.tour !== undefined;
  if (narrowed && showId === undefined) return null;
  return { kind: node, id: nodeId, scope };
}

/** The address `parseChildRequest` reads a row's children request from. */
export function childrenUrl({ kind, id, scope }: NonNullable<ListRow["node"]>): string {
  return withQuery(`/api/children/${kind}/${id}`, scope ? scopeParams(addressed(scope)) : "");
}

/** Addresses name the series `show`, as the stats page's do. */
const addressed = ({ series, ...scope }: ChildScope) => ({ ...scope, show: series });

function scopeOf(search: URLSearchParams, series: number | undefined): ChildScope {
  const query = parseStatsQuery(searchParamsOf(search));
  return {
    series,
    from: query.from ?? undefined,
    to: query.to ?? undefined,
    episodes: query.episodes ?? undefined,
    tour: idParam(search, "tour"),
    search: query.search,
    genres: query.genres,
    releasedFrom: query.releasedFrom,
    releasedTo: query.releasedTo,
    creditedWith: idParam(search, "with"),
    track: idParam(search, "track"),
  };
}

function idParam(search: URLSearchParams, name: string): number | undefined {
  const text = search.get(name);
  return (text === null ? null : plainId(text)) ?? undefined;
}
