/** A favorite as the site names it: an episode by its event id, the rest by their slug. */
export type FavoriteTarget =
  { kind: "episode"; ref: number } | { kind: "song" | "artist" | "show"; ref: string };

export type FavoriteKind = FavoriteTarget["kind"];
