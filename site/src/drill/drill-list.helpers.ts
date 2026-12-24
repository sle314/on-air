import type { Children } from "@/drill/children";
import { type ListRow, type NodeKind, opensUnder } from "@/list/rows";

/** How many rows an opened row shows before offering the rest. */
export const FIRST_CHILDREN = 20;

/** An episode's or concert's songs are a playlist, read whole; other lists can run long. */
export const childLimit = (kind: NodeKind): number | undefined =>
  kind === "episode" || kind === "concert" ? undefined : FIRST_CHILDREN;

/** What a row opens to, unless that would open back to a kind already shown above it. */
export const openableNode = (row: ListRow, above: readonly NodeKind[]) =>
  row.node && opensUnder(row.node.kind, above) ? row.node : undefined;

export function drillListView({
  rows,
  start,
  numbered,
  above,
  limit,
  all,
}: {
  rows: ListRow[];
  start: number;
  numbered: boolean;
  above: readonly NodeKind[];
  limit?: number;
  all: boolean;
}) {
  const shown = all || limit === undefined ? rows : rows.slice(0, limit);
  return {
    items: shown.map((row, index) => ({ row, rank: numbered ? start + index : undefined })),
    rankDigits: String(start + shown.length - 1).length,
    // A row keeps a chevron's width free only to line up with a row beside it that has one.
    gutter: rows.some((row) => openableNode(row, above)),
    truncated: shown.length < rows.length,
    total: rows.length,
    // Only these rows load the visitor's marks or favorites, so only they can fail to.
    loadsMarks: rows.some((row) => row.concert && !row.concert.unmark),
    loadsFavorites: rows.some((row) => row.favorite && !row.favorite.remove),
  };
}

/** The first link or button of the row at `index` (from 0) of a drill list's own rows. */
export const rowControlSelector = (index: number) =>
  `:scope > * > li:nth-child(${index + 1}) :is(a, button)`;

export const openedView = (result: Children) => ({
  note: result.note,
  rows: result.rows.length > 0 ? result.rows : null,
  empty: result.empty,
});
