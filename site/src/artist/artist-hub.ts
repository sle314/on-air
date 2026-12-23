import { type Artist, artistBySlug, getArtist } from "@/artist/queries";
import { type LiveSeries, liveSeriesOf } from "@/live/queries";
import { decoded } from "@/shared/urls";

/** An artist as its pages show it: what the radio played, its concerts, or both. */
export interface ArtistHub {
  slug: string;
  name: string;
  radio: Artist | undefined;
  live: LiveSeries | undefined;
}

/** The artist a route's segment names, when the radio played them or their concerts are
 * loaded; others have no page. */
export async function artistHubOf(
  params: Promise<{ ref: string }>,
): Promise<ArtistHub | undefined> {
  const slug = decoded((await params).ref);
  const id = await artistBySlug(slug);
  if (id === undefined) return undefined;
  const [radio, live] = await Promise.all([getArtist(id), liveSeriesOf(slug)]);
  const name = radio?.name ?? live?.name;
  return name === undefined ? undefined : { slug, name, radio, live };
}
