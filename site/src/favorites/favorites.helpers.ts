import { type FavoriteTarget, favoriteTarget } from "@/marks/action-input";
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

/** A star from the visitor's favorites: shown once they are known to be signed in and their
 * favorites came, disabled while they load. Had they failed to come, the star would look
 * unpressed, so it is hidden, and only a star told to (`tellsLoadError`) says why. */
export function favoriteStarView(
  state: MarkState,
  phase: MarkPhase,
  error: StarFailure | null,
  tellsLoadError: boolean,
) {
  const loadFailed = phase === "failed";
  return {
    shown: state !== "hidden" && !loadFailed,
    pressed: state === "marked",
    busy: state === "checking",
    error: loadFailed && tellsLoadError ? ("loadFailed" as const) : error,
  };
}
