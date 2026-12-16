import type { MetadataRoute } from "next";
import { cacheLoadedData } from "@/db/cache";
import { artistParams, episodeParams, songParams } from "@/db/routes";
import { absolute } from "@/seo/metadata";
import { artistPath, showPath, songPath } from "@/shared/urls";
import { listShows } from "@/show/queries";

/** Every page worth finding, once the site knows its own address: a sitemap needs full ones. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLoadedData();
  const [shows, episodes, songs, artists] = await Promise.all([
    listShows(),
    episodeParams(),
    songParams(),
    artistParams(),
  ]);
  const paths = [
    "/",
    "/stats",
    ...shows.map((show) => showPath(show.slug)),
    ...episodes.map(({ ref }) => `/episodes/${encodeURIComponent(ref)}`),
    ...songs.map(({ ref }) => songPath(ref)),
    ...artists.map(({ ref }) => artistPath(ref)),
  ];
  return paths.flatMap((path) => {
    const url = absolute(path);
    return url ? [{ url }] : [];
  });
}
