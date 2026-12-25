import { showFavorite } from "@/favorites/favorites.helpers";
import type { Translate } from "@/i18n/index";
import { showPath } from "@/shared/urls";
import { showProgress } from "@/show/progress.helpers";
import type { ShowSummary } from "@/show/queries";

export function showsPageView(shows: ShowSummary[], t: Translate<"show.progress">) {
  return {
    empty: shows.length === 0,
    cards: shows.map((show) => ({
      id: show.id,
      href: showPath(show.slug),
      imageUrl: show.imageUrl,
      name: show.name,
      progress: showProgress(show, t),
      favorite: showFavorite(show),
    })),
  };
}
