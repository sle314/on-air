"use server";

import { favoriteTarget } from "@/marks/action-input";
import type { FavoriteKind, FavoriteTarget } from "@/marks/favorite-target";
import { addFavorite, favoriteTargets, removeFavorite } from "@/marks/favorites";
import { signedInVisitor } from "@/marks/signed-in-visitor";

/** The signed-in visitor's favorites that name something on the site, the newest first; null
 * when no one is signed in. */
export async function favorites(): Promise<FavoriteTarget[] | null> {
  const signedIn = await signedInVisitor();
  if (!signedIn) return null;
  return favoriteTargets(signedIn.db, signedIn.person);
}

/** Keeps or drops a favorite; returns whether it is one now, "full" when the visitor keeps
 * the most one may, or null when signed out. Throws on what no page of the site sends, so a
 * caller says it failed, not that it signed out. */
export async function setFavorite(
  kind: FavoriteKind,
  ref: FavoriteTarget["ref"],
  on: boolean,
): Promise<boolean | "full" | null> {
  const favorite = favoriteTarget(kind, ref);
  if (!favorite || typeof on !== "boolean") throw new Error("invalid_favorite");
  const signedIn = await signedInVisitor();
  if (!signedIn) return null;
  if (on) return addFavorite(signedIn.db, signedIn.person, favorite);
  await removeFavorite(signedIn.db, signedIn.person, favorite);
  return false;
}
