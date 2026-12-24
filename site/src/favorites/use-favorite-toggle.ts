import { favoriteKey, starError } from "@/favorites/favorites.helpers";
import { markedFavorites } from "@/favorites/marked-favorites";
import type { FavoriteTarget } from "@/marks/favorite-target";
import { useMarkToggle } from "@/marks/use-mark-toggle";

/** What a star, on a page or a row, knows of one favorite, and the way to change it. */
export const useFavoriteToggle = (favorite: FavoriteTarget) =>
  useMarkToggle(markedFavorites, favoriteKey(favorite), starError);
