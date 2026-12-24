import { favoriteKey, favoriteStarView, removeError } from "@/favorites/favorites.helpers";
import { markedFavorites } from "@/favorites/marked-favorites";
import { useFavoriteToggle } from "@/favorites/use-favorite-toggle";
import type { FavoriteTarget } from "@/marks/favorite-target";
import { useRowRemoval } from "@/marks/use-row-removal";

/** A row's star; a failed load is told once above the list, never on a row. */
export function useRowStar(favorite: FavoriteTarget) {
  const { state, phase, error, toggle } = useFavoriteToggle(favorite);
  return { ...favoriteStarView(state, phase, error, false), toggle };
}

export function useRowRemove(favorite: FavoriteTarget) {
  return useRowRemoval(async () =>
    removeError(await markedFavorites.unmark(favoriteKey(favorite))),
  );
}
