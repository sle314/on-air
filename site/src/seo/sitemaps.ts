import type { MetadataRoute } from "next";
import { creditedArtistSlugs } from "@/artist/queries";
import { cacheLoadedData } from "@/db/cache";
import { episodeAddresses } from "@/episode/queries";
import { everyConcert, liveArtistSlugs } from "@/live/queries";
import { absolute } from "@/seo/metadata";
import {
  artistPath,
  concertPath,
  episodePath,
  LIVE_PATH,
  LIVE_STATS_PATH,
  SHOWS_PATH,
  showPath,
  songPath,
} from "@/shared/urls";
import { listShows } from "@/show/queries";
import { songSlugs } from "@/song/queries";
import { STATS_PATHS } from "@/stats/stats-query";

/** Search engines read at most this many addresses from one sitemap. */
const PER_SITEMAP = 50_000;

const KINDS = ["pages", "episodes", "songs", "artists", "concerts"] as const;
type Kind = (typeof KINDS)[number];

async function pathsOf(kind: Kind): Promise<string[]> {
  switch (kind) {
    case "pages":
      return [
        "/",
        LIVE_PATH,
        SHOWS_PATH,
        STATS_PATHS.highlights,
        LIVE_STATS_PATH,
        ...(await listShows()).map((show) => showPath(show.slug)),
      ];
    case "episodes":
      return (await episodeAddresses()).map((episode) => episodePath(episode.id, episode.airDate));
    case "songs":
      return (await songSlugs()).map(songPath);
    case "artists": {
      const [artists, bands] = await Promise.all([creditedArtistSlugs(), liveArtistSlugs()]);
      return [...new Set([...artists, ...bands])].map(artistPath);
    }
    case "concerts":
      return (await everyConcert()).map((concert) =>
        concertPath(concert.artistSlug, concert.id, concert.date, concert.city),
      );
  }
}

/** One sitemap per kind of page and per `PER_SITEMAP` of them, as "songs-0", "songs-1". */
export async function sitemapIds(): Promise<{ id: string }[]> {
  "use cache";
  cacheLoadedData();
  const counts = await Promise.all(KINDS.map(async (kind) => (await pathsOf(kind)).length));
  return KINDS.flatMap((kind, index) => {
    const parts = Math.max(1, Math.ceil((counts[index] ?? 0) / PER_SITEMAP));
    return Array.from({ length: parts }, (_, part) => ({ id: `${kind}-${part}` }));
  });
}

/** The full address of every sitemap, for robots.txt; none until the site knows its own. */
export async function sitemapUrls(): Promise<string[]> {
  const sitemaps = await sitemapIds();
  return sitemaps.flatMap(({ id }) => absolute(`/sitemap/${id}.xml`) ?? []);
}

/** One part of every page worth finding, once the site knows its own address: a sitemap
 * needs full ones. */
export async function sitemapPart(id: string): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLoadedData();
  const [kind, part] = id.split("-");
  const known = KINDS.find((each) => each === kind);
  if (!known || part === undefined || !/^\d+$/.test(part)) return [];
  const start = Number(part) * PER_SITEMAP;
  const paths = (await pathsOf(known)).slice(start, start + PER_SITEMAP);
  return paths.flatMap((path) => {
    const url = absolute(path);
    return url ? [{ url }] : [];
  });
}
