import { type FavoriteTarget, favoriteTarget } from "@/marks/action-input";
import { markButtonView } from "@/marks/mark-button.helpers";
import type { MarkOutcome, MarkPhase, MarkState } from "@/marks/marked-store";

/** A favorite as the page's store keys it: "song:<slug>", "episode:<id>". */
export const favoriteKey = (favorite: FavoriteTarget): string => `${favorite.kind}:${favorite.ref}`;

/** The favorite a key names, or null for a key no page makes. */
export function parseFavoriteKey(key: string): FavoriteTarget | null {
  const colon = key.indexOf(":");
  if (colon < 0) return null;
  const kind = key.slice(0, colon);
  const ref = key.slice(colon + 1);
  return favoriteTarget(kind, kind === "episode" && /^\d+$/.test(ref) ? Number(ref) : ref);
}

export type StarFailure = "failed" | "refused" | "signedOut";

export type RemoveFailure = "failed" | "removeSignedOut";

/** What Remove says when a removal didn't go through, as a `favorites` message. */
export function removeError(outcome: MarkOutcome): RemoveFailure | null {
  if (outcome === "saved") return null;
  return outcome === "signed-out" ? "removeSignedOut" : "failed";
}

/** What the star says when a change didn't go through, as a `favorites` message: refused when
 * the server kept nothing, as at the most favorites one may keep. */
export function starError(outcome: MarkOutcome): StarFailure | null {
  if (outcome === "saved") return null;
  return outcome === "signed-out" ? "signedOut" : outcome;
}

/** A star; when the favorites failed to come only a star told to (`tellsLoadError`) says why. */
export function favoriteStarView(
  state: MarkState,
  phase: MarkPhase,
  error: StarFailure | null,
  tellsLoadError: boolean,
) {
  return {
    ...markButtonView(state, phase),
    error: phase === "failed" && tellsLoadError ? ("loadFailed" as const) : error,
  };
}
