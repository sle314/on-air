import { markedFavorites } from "@/favorites/marked-favorites";
import { useLoadError } from "@/marks/use-load-error";

export function useFavoritesLoadError() {
  return { failed: useLoadError(markedFavorites) };
}
