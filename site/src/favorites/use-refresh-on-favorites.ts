import { markedFavorites } from "@/favorites/marked-favorites";
import { useRefreshOn } from "@/marks/use-refresh-on";

export const useRefreshOnFavorites = (focusIds: readonly string[]) =>
  useRefreshOn(markedFavorites, focusIds);
