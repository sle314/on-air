import { favoriteStarView } from "@/favorites/favorites.helpers";
import { useFavoriteToggle } from "@/favorites/use-favorite-toggle";
import type { FavoriteTarget } from "@/marks/action-input";

/** A row's star; a failed load is told once above the list, never on a row. */
export function useRowFavorite(favorite: FavoriteTarget) {
  const { state, phase, error, toggle } = useFavoriteToggle(favorite);
  return { ...favoriteStarView(state, phase, error, false), toggle };
}
