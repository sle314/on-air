import { useState, useSyncExternalStore } from "react";
import {
  favoriteKey,
  favoriteStarView,
  type StarFailure,
  starError,
} from "@/favorites/favorites.helpers";
import { markedFavorites } from "@/favorites/marked-favorites";
import type { FavoriteTarget } from "@/marks/action-input";

// Prerendered for everyone: the server draws no star and reads no session.
const hidden = () => "hidden" as const;
const signedOutOnServer = () => "signed-out" as const;

export function useFavoriteStar(favorite: FavoriteTarget) {
  const key = favoriteKey(favorite);
  const state = useSyncExternalStore(
    markedFavorites.subscribe,
    () => markedFavorites.stateOf(key),
    hidden,
  );
  const phase = useSyncExternalStore(
    markedFavorites.subscribe,
    markedFavorites.phase,
    signedOutOnServer,
  );
  const [error, setError] = useState<StarFailure | null>(null);
  return {
    ...favoriteStarView(state, phase, error),
    toggle: async () => {
      setError(null);
      setError(starError(await markedFavorites.toggle(key)));
    },
  };
}
