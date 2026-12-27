import "server-only";
import { BAND_PARAM } from "@/live/live-index-page.helpers";
import { liveScope } from "@/live/live-songs-page.helpers";
import {
  type BandAlbum,
  type BandConcert,
  bandAlbums,
  bandSetlists,
  type ConcertSummary,
  concertList,
  everyConcert,
  type LiveSeries,
  liveSeriesList,
  type SetlistPlay,
} from "@/live/queries";
import { EVERY_DATE } from "@/live/tours.helpers";
import { markedEventIds } from "@/marks/marks";
import { type MarkedBand, pickFromMarks } from "@/marks/my-concerts.helpers";
import { signedInVisitor } from "@/marks/signed-in-visitor";
import { firstParam, type SearchParams } from "@/shared/urls";
import { type SongStat, songStats } from "@/stats/queries";

/** A band the visitor saw, with everything it played, to tell what they caught. */
export interface SeenBand {
  band: LiveSeries;
  plays: SetlistPlay[];
  songs: SongStat[];
  /** Every concert of the band, the visitor's or not, for the tour each was part of. */
  concerts: ConcertSummary[];
  albums: BandAlbum[];
}

export interface MyConcerts {
  pickedConcerts: BandConcert[];
  /** Every concert the visitor marked, of every band. */
  marked: BandConcert[];
  bands: MarkedBand[];
  picked: SeenBand | null;
}

export interface MarkedConcerts {
  /** Every concert the visitor marked, of every band. */
  concerts: BandConcert[];
  /** Every band with concerts, marked or not. */
  series: LiveSeries[];
}

/** The concerts the signed-in visitor marked, or null when no one is signed in. */
export async function myMarkedConcerts(): Promise<MarkedConcerts | null> {
  const signedIn = await signedInVisitor();
  if (!signedIn) return null;
  const [ids, concerts, series] = await Promise.all([
    markedEventIds(signedIn.db, signedIn.person),
    everyConcert(),
    liveSeriesList(),
  ]);
  const marked = new Set(ids);
  return { concerts: concerts.filter((concert) => marked.has(concert.id)), series };
}

/** The signed-in visitor's marked concerts of one band, the one the address names or the most
 * marked, with its setlists; or null when no one is signed in. Only the marks are the
 * visitor's; the rest is the site's cached data. */
export async function myConcerts(raw: SearchParams): Promise<MyConcerts | null> {
  const marked = await myMarkedConcerts();
  if (!marked) return null;
  const mine = pickFromMarks(marked.series, marked.concerts, firstParam(raw, BAND_PARAM));
  if (!mine.picked) return { ...mine, picked: null };
  const band = mine.picked;
  const [plays, songs, bandConcerts, albums] = await Promise.all([
    bandSetlists(band.id),
    songStats(liveScope(band.id, EVERY_DATE)),
    concertList(band.id),
    bandAlbums(band.id),
  ]);
  return { ...mine, picked: { band, plays, songs, concerts: bandConcerts, albums } };
}
