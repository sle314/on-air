import type { NodeKind } from "@/list/rows";
import { parseRef } from "@/shared/urls";

export interface ChildRequest {
  kind: NodeKind;
  id: number;
  /** Keep the children to this show, as the row that was opened is counted on it. */
  show?: number;
}

const KINDS: readonly NodeKind[] = ["artist", "song", "episode"];

/** The request a children address names, or null when it names none. */
export function parseChildRequest(
  kind: string,
  id: string,
  show: string | null,
): ChildRequest | null {
  const node = KINDS.find((known) => known === kind);
  const nodeId = plainId(id);
  const showId = show === null ? undefined : plainId(show);
  if (!node || nodeId === null || showId === null) return null;
  return { kind: node, id: nodeId, show: showId };
}

/** A bare positive id, as in a page address but without its slug. */
function plainId(text: string): number | null {
  const ref = parseRef(text);
  return ref && !ref.slug ? ref.id : null;
}
