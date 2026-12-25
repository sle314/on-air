import { type FavoriteTarget, isEventFavoriteKind } from "@/marks/favorite-target";

// Slugs have no set length: far above any real one, only to keep a script from sending a novel.
const LONGEST_SLUG = 1000;

// Server actions take whatever a request sends, whatever their types say, so these check
// values of any type.

export const isEventId = (eventId: unknown): eventId is number =>
  Number.isSafeInteger(eventId) && (eventId as number) > 0;

/** The favorite the kind and ref name the way the site does, before any lookup; else null. */
export function favoriteTarget(kind: unknown, ref: unknown): FavoriteTarget | null {
  if (isEventFavoriteKind(kind)) return isEventId(ref) ? { kind, ref } : null;
  if (kind === "song" || kind === "artist" || kind === "show") {
    return typeof ref === "string" && ref.length > 0 && ref.length <= LONGEST_SLUG
      ? { kind, ref }
      : null;
  }
  return null;
}
