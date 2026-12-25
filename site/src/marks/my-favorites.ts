import "server-only";
import { airedArtistsBySlugs, artistsWithPage } from "@/artist/queries";
import { episodesByIds } from "@/episode/queries";
import { everyConcert, liveSeriesList } from "@/live/queries";
import { favoriteTargets } from "@/marks/favorites";
import { type FavoriteLists, favoriteLists, favoriteRefs } from "@/marks/my-favorites.helpers";
import { signedInVisitor } from "@/marks/signed-in-visitor";
import { showsBySlugs } from "@/show/queries";
import { songsBySlugs } from "@/song/queries";

/** The signed-in visitor's favorites that name something on the site, by kind, in
 * `favoriteLists`' order; or null when no one is signed in. Only the favorites are the
 * visitor's; the rest is the site's data. */
export async function myFavorites(): Promise<FavoriteLists | null> {
  const signedIn = await signedInVisitor();
  if (!signedIn) return null;
  const targets = await favoriteTargets(signedIn.db, signedIn.person);
  if (targets.length === 0)
    return { songs: [], artists: [], shows: [], episodes: [], concerts: [] };
  const refs = favoriteRefs(targets);
  const [songs, artists, shows, episodes, concerts, bands, artistPages] = await Promise.all([
    songsBySlugs(refs.songs),
    airedArtistsBySlugs(refs.artists),
    showsBySlugs(refs.shows),
    episodesByIds(refs.episodes),
    everyConcert(),
    liveSeriesList(),
    artistsWithPage(),
  ]);
  return favoriteLists(refs, { songs, artists, shows, episodes, concerts, bands, artistPages });
}
