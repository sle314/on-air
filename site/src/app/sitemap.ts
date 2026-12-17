import type { MetadataRoute } from "next";
import { creditedArtistSlugs } from "@/artist/queries";
import { cacheLoadedData } from "@/db/cache";
import { episodeAddresses } from "@/episode/queries";
import { absolute } from "@/seo/metadata";
import { artistPath, episodePath, showPath, songPath } from "@/shared/urls";
import { listShows } from "@/show/queries";
import { airedSongSlugs } from "@/song/queries";

/** Every page worth finding, once the site knows its own address: a sitemap needs full ones. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLoadedData();
  const [shows, episodes, songs, artists] = await Promise.all([
    listShows(),
    episodeAddresses(),
    airedSongSlugs(),
    creditedArtistSlugs(),
  ]);
  const paths = [
    "/",
    "/stats",
    ...shows.map((show) => showPath(show.slug)),
    ...episodes.map((episode) => episodePath(episode.id, episode.airDate)),
    ...songs.map(songPath),
    ...artists.map(artistPath),
  ];
  return paths.flatMap((path) => {
    const url = absolute(path);
    return url ? [{ url }] : [];
  });
}
