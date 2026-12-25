/** A favorite as the site names it: an episode or a concert by its event id, the rest by their
 * slug. */
export type FavoriteTarget =
  { kind: "episode" | "concert"; ref: number } | { kind: "song" | "artist" | "show"; ref: string };

export type FavoriteKind = FavoriteTarget["kind"];

/** A favorite with how a screen reader names its star. */
export type NamedFavorite = FavoriteTarget & { name: string };

/** Each kind of favorite that names an event, with the `events.kind` it names. */
export const EVENT_KIND_OF_FAVORITE = { episode: "radio", concert: "concert" } as const;
export type EventFavoriteKind = keyof typeof EVENT_KIND_OF_FAVORITE;

export const isEventFavoriteKind = (kind: unknown): kind is EventFavoriteKind =>
  typeof kind === "string" && Object.hasOwn(EVENT_KIND_OF_FAVORITE, kind);
