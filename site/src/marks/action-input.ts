/** A favorite as the site names it: an episode by its event id, the rest by their slug. */
export type FavoriteTarget =
  { kind: "episode"; ref: number } | { kind: "song" | "artist" | "show"; ref: string };

export type FavoriteKind = FavoriteTarget["kind"];

const LONGEST_SLUG = 200;

// Server actions take whatever a request sends, whatever their types say, so these check
// values of any type.

export const isEventId = (eventId: unknown): eventId is number =>
  Number.isSafeInteger(eventId) && (eventId as number) > 0;

/** The favorite the kind and ref name the way the site does, before any lookup; else null. */
export function favoriteTarget(kind: unknown, ref: unknown): FavoriteTarget | null {
  if (kind === "episode") return isEventId(ref) ? { kind, ref } : null;
  if (kind === "song" || kind === "artist" || kind === "show") {
    return typeof ref === "string" && ref.length > 0 && ref.length <= LONGEST_SLUG
      ? { kind, ref }
      : null;
  }
  return null;
}
