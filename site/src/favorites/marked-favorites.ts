import { hasSignedInHint } from "@/account/signed-in-hint";
import { favoriteKey, parseFavoriteKey } from "@/favorites/favorites.helpers";
import { createMarkedSet, forgetOnSignOut, reloadOnRestore } from "@/marks/marked-store";
import { signedOutEverywhere } from "@/marks/signed-out";

// Imported when first used: a page with no star never loads the server's code.
const actions = () => import("@/marks/favorite-actions");

/** The page's one store of the visitor's favorites, keyed as `favoriteKey` makes them. */
export const markedFavorites = createMarkedSet<string>({
  load: async () => (await (await actions()).favorites())?.map(favoriteKey) ?? null,
  set: async (key, on) => {
    const favorite = parseFavoriteKey(key);
    if (!favorite) throw new Error("unknown_favorite_key");
    return (await actions()).setFavorite(favorite.kind, favorite.ref, on);
  },
  hasHint: () => hasSignedInHint(document.cookie),
  signedOut: signedOutEverywhere,
});

forgetOnSignOut(markedFavorites);
reloadOnRestore(markedFavorites);
