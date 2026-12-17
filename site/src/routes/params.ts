import { creditedArtistSlugs } from "@/artist/queries";
import { episodeAddresses } from "@/episode/queries";
import { episodeRef } from "@/shared/urls";
import { listShows } from "@/show/queries";
import { airedSongSlugs } from "@/song/queries";

interface RefParams {
  ref: string;
}

/** The build refuses an empty list, so a database not loaded yet gets one page that names
 * nothing and renders "not found". */
const orPlaceholder = <Params>(params: Params[], placeholder: Params) =>
  params.length > 0 ? params : [placeholder];

const NO_REF: RefParams = { ref: "0" };

export async function episodeParams(): Promise<RefParams[]> {
  const episodes = await episodeAddresses();
  return orPlaceholder(
    episodes.map((episode) => ({ ref: episodeRef(episode.id, episode.airDate) })),
    NO_REF,
  );
}

export async function songParams(): Promise<RefParams[]> {
  return orPlaceholder(
    (await airedSongSlugs()).map((ref) => ({ ref })),
    NO_REF,
  );
}

export async function artistParams(): Promise<RefParams[]> {
  return orPlaceholder(
    (await creditedArtistSlugs()).map((ref) => ({ ref })),
    NO_REF,
  );
}

export async function showParams(): Promise<{ slug: string }[]> {
  const shows = await listShows();
  return orPlaceholder(
    shows.map((show) => ({ slug: show.slug })),
    { slug: "none" },
  );
}
