import { favoriteStarView } from "@/favorites/favorites.helpers";
import { markedFavorites } from "@/favorites/marked-favorites";
import { useFavoriteToggle } from "@/favorites/use-favorite-toggle";
import type { FavoriteTarget } from "@/marks/favorite-target";
import { useLoadError } from "@/marks/use-load-error";

export function useFavoriteStar(favorite: FavoriteTarget) {
  const { state, phase, error, toggle } = useFavoriteToggle(favorite);
  // A page's lists say a failed load too: only the first place on the page tells it.
  const tellsLoadError = useLoadError(markedFavorites);
  return { ...favoriteStarView(state, phase, error, tellsLoadError), toggle };
}
