import type { Translate } from "@/i18n/index";
import { favoriteTarget } from "@/marks/action-input";
import { type FavoriteTarget, isEventFavoriteKind } from "@/marks/favorite-target";
import { markButtonView } from "@/marks/mark-button.helpers";
import type { MarkOutcome, MarkPhase, MarkState } from "@/marks/marked-store";

/** A favorite as the page's store keys it: "song:<slug>", "episode:<id>", "concert:<id>". */
export const favoriteKey = (favorite: FavoriteTarget): string => `${favorite.kind}:${favorite.ref}`;

/** The favorite a key names, or null for a key no page makes. */
export function parseFavoriteKey(key: string): FavoriteTarget | null {
  const colon = key.indexOf(":");
  if (colon < 0) return null;
  const kind = key.slice(0, colon);
  const ref = key.slice(colon + 1);
  return favoriteTarget(kind, isEventFavoriteKind(kind) && /^\d+$/.test(ref) ? Number(ref) : ref);
}

/** A show's favorite, named by the show. */
export const showFavorite = (show: { slug: string; name: string }) =>
  ({ kind: "show", ref: show.slug, name: show.name }) as const;

/** An artist's favorite, named by the artist; a band's too, by its artist's slug. */
export const artistFavorite = (artist: { slug: string; name: string }) =>
  ({ kind: "artist", ref: artist.slug, name: artist.name }) as const;

/** A song's favorite, named by its title and credit. */
export const songFavorite = (
  song: { slug: string; title: string; artist: string },
  t: Translate<"favorites.songName">,
) =>
  ({
    kind: "song",
    ref: song.slug,
    name: t("favorites.songName", { title: song.title, artist: song.artist }),
  }) as const;

/** An episode's favorite, named by its show and air date, else its own title. */
export const episodeFavorite = (
  episode: { id: number; title: string; show: string | null | undefined; date: string },
  t: Translate<"favorites.episodeName">,
) =>
  ({
    kind: "episode",
    ref: episode.id,
    name: episode.show
      ? t("favorites.episodeName", { show: episode.show, date: episode.date })
      : episode.title,
  }) as const;

type StarFailure = "failed" | "refused" | "full" | "signedOut";

type RemoveFailure = "failed" | "removeSignedOut";

/** What Remove says when a removal didn't go through, as a `favorites` message. */
export function removeError(outcome: MarkOutcome): RemoveFailure | null {
  if (outcome === "saved") return null;
  return outcome === "signed-out" ? "removeSignedOut" : "failed";
}

/** What the star says when a change didn't go through, as a `favorites` message: full at the
 * most favorites one may keep, refused when the server kept nothing for another reason. */
export function starError(outcome: MarkOutcome): StarFailure | null {
  if (outcome === "saved") return null;
  return outcome === "signed-out" ? "signedOut" : outcome;
}

/** A star; when the favorites failed to come only a star told to (`tellsLoadError`) says why. */
export function favoriteStarView(
  state: MarkState,
  phase: MarkPhase,
  error: StarFailure | null,
  tellsLoadError: boolean,
) {
  return {
    ...markButtonView(state, phase),
    error: phase === "failed" && tellsLoadError ? ("loadFailed" as const) : error,
  };
}
