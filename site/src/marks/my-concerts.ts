import "server-only";
import { currentPerson } from "@/account/session";
import { signInSettings } from "@/account/sign-in-settings";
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
import { type SongStat, songStats } from "@/stats/queries";

/** A band the visitor saw, with everything it played, to tell what they caught. */
export interface SeenBand {
  band: LiveSeries;
  plays: SetlistPlay[];
  songs: SongStat[];
}

export interface MyConcerts {
  concerts: BandConcert[];
  bands: SeenBand[];
}

/** The signed-in visitor's marked concerts with their bands' setlists, or null when no one is
 * signed in. Only the marks are the visitor's; the rest is the site's cached data. */
export async function myConcerts(): Promise<MyConcerts | null> {
  const settings = signInSettings();
  const person = settings && (await currentPerson());
  if (!settings || !person) return null;
  const [ids, concerts, series] = await Promise.all([
    markedEventIds(marksDatabase(settings.marksUrl), person),
    everyConcert(),
    liveSeriesList(),
  ]);
  const marked = new Set(ids);
  const mine = concerts.filter((concert) => marked.has(concert.id));
  const seenIds = new Set(mine.map((concert) => concert.seriesId));
  const seen = series.filter((band) => seenIds.has(band.id));
  const bands = await Promise.all(
    seen.map(async (band) => {
      const [plays, songs] = await Promise.all([
        bandSetlists(band.id),
        songStats(liveScope(band.id, EVERY_DATE)),
      ]);
      return { band, plays, songs };
    }),
  );
  return { concerts: mine, bands };
}
