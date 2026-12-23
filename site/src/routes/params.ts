import { mostAiredArtistSlugs } from "@/artist/queries";
import { newestEpisodeAddresses } from "@/episode/queries";
import { bandSongAddresses, liveArtistSlugs, newestConcerts } from "@/live/queries";
import { concertRef, episodeRef } from "@/shared/urls";
import { listShows } from "@/show/queries";
import { mostAiredSongSlugs } from "@/song/queries";

interface RefParams {
  ref: string;
}

/** The build refuses an empty list, so a database not loaded yet gets one page that names
 * nothing and renders "not found". */
const orPlaceholder = <Params>(params: Params[], placeholder: Params) =>
  params.length > 0 ? params : [placeholder];

const NO_REF: RefParams = { ref: "0" };

/** How many of each kind of detail page the build renders; the rest render on first visit
 * and are cached from then on, which keeps the build short as the archive grows. */
const PRERENDERED = 5;

export async function episodeParams(): Promise<RefParams[]> {
  const episodes = await newestEpisodeAddresses(PRERENDERED);
  return orPlaceholder(
    episodes.map((episode) => ({ ref: episodeRef(episode.id, episode.airDate) })),
    NO_REF,
  );
}

export async function songParams(): Promise<RefParams[]> {
  return orPlaceholder(
    (await mostAiredSongSlugs(PRERENDERED)).map((ref) => ({ ref })),
    NO_REF,
  );
}

export async function artistParams(): Promise<RefParams[]> {
  return orPlaceholder(
    (await mostAiredArtistSlugs(PRERENDERED)).map((ref) => ({ ref })),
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

export async function liveParams(): Promise<RefParams[]> {
  return orPlaceholder(
    (await liveArtistSlugs()).map((ref) => ({ ref })),
    NO_REF,
  );
}

export async function concertParams(): Promise<(RefParams & { concert: string })[]> {
  const concerts = await newestConcerts(PRERENDERED);
  return orPlaceholder(
    concerts.map((concert) => ({
      ref: concert.artistSlug,
      concert: concertRef(concert.id, concert.date, concert.city),
    })),
    { ...NO_REF, concert: "0" },
  );
}

export async function bandSongParams(): Promise<(RefParams & { song: string })[]> {
  const songs = await bandSongAddresses(PRERENDERED);
  return orPlaceholder(
    songs.map((song) => ({ ref: song.artistSlug, song: song.songSlug })),
    { ...NO_REF, song: "0" },
  );
}
