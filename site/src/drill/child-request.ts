import type { ChildScope } from "@/db/scope";
import type { ListRow, NodeKind } from "@/list/rows";
import { parseRef, type SearchParams, withQuery } from "@/shared/urls";
import { parseStatsQuery, scopeParams } from "@/stats/stats-query";

export interface ChildRequest {
  kind: NodeKind;
  id: number;
  scope: ChildScope;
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
  // Dates and picked episodes are snapped to their show's episodes, so they need one.
  const narrowed =
    scope.from !== undefined || scope.to !== undefined || scope.episodes !== undefined;
  if (narrowed && showId === undefined) return null;
  return { kind: node, id: nodeId, scope };
}

/** The address `parseChildRequest` reads a row's children request from. */
export function childrenUrl({ kind, id, scope }: NonNullable<ListRow["node"]>): string {
  return withQuery(`/api/children/${kind}/${id}`, scope ? scopeParams(scope) : "");
}

function scopeOf(search: URLSearchParams, show: number | undefined): ChildScope {
  const raw: SearchParams = {};
  for (const name of new Set(search.keys())) raw[name] = search.getAll(name);
  const query = parseStatsQuery(raw);
  return {
    show,
    from: query.from ?? undefined,
    to: query.to ?? undefined,
    episodes: query.episodes ?? undefined,
    genres: query.genres,
    releasedFrom: query.releasedFrom,
    releasedTo: query.releasedTo,
  };
}

/** A bare positive id, as in a page address but without its slug. */
function plainId(text: string): number | null {
  const ref = parseRef(text);
  return ref && !ref.slug ? ref.id : null;
}
