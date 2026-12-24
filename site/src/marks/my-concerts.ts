import "server-only";
import { currentPerson } from "@/account/session";
import { signInSettings } from "@/account/sign-in-settings";
import { BAND_PARAM } from "@/live/live-index-page.helpers";
import { liveScope } from "@/live/live-songs-page.helpers";
import {
  type BandConcert,
  bandSetlists,
  everyConcert,
  type LiveSeries,
  liveSeriesList,
  type SetlistPlay,
} from "@/live/queries";
import { EVERY_DATE } from "@/live/tours.helpers";
import { markedEventIds } from "@/marks/marks";
import { marksDatabase } from "@/marks/marks-database";
import { type MarkedBand, pickFromMarks } from "@/marks/my-concerts.helpers";
import { firstParam, type SearchParams } from "@/shared/urls";
import { type SongStat, songStats } from "@/stats/queries";

/** A band the visitor saw, with everything it played, to tell what they caught. */
export interface SeenBand {
  band: LiveSeries;
  plays: SetlistPlay[];
  songs: SongStat[];
}

export interface MyConcerts {
  pickedConcerts: BandConcert[];
  bands: MarkedBand[];
  picked: SeenBand | null;
}

/** The signed-in visitor's marked concerts of one band, the one the address names or the most
 * marked, with its setlists; or null when no one is signed in. Only the marks are the
 * visitor's; the rest is the site's cached data. */
export async function myConcerts(raw: SearchParams): Promise<MyConcerts | null> {
  const settings = signInSettings();
  const person = settings && (await currentPerson());
  if (!settings || !person) return null;
  const [ids, concerts, series] = await Promise.all([
    markedEventIds(marksDatabase(settings.marksUrl), person),
    everyConcert(),
    liveSeriesList(),
  ]);
  const marked = new Set(ids);
  const mine = pickFromMarks(
    series,
    concerts.filter((concert) => marked.has(concert.id)),
    firstParam(raw, BAND_PARAM),
  );
  if (!mine.picked) return { ...mine, picked: null };
  const band = mine.picked;
  const [plays, songs] = await Promise.all([
    bandSetlists(band.id),
    songStats(liveScope(band.id, EVERY_DATE)),
  ]);
  return { ...mine, picked: { band, plays, songs } };
}
