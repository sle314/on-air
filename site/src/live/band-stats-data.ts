import { bandStatsQuery, keptBandData } from "@/live/band-stats.helpers";
import { liveScope } from "@/live/live-songs-page.helpers";
import { bandSetlists, bandTours, concertList, type LiveSeries } from "@/live/queries";
import type { SearchParams } from "@/shared/urls";
import { songStats } from "@/stats/queries";

/** A band's concerts, plays and songs, and those its stats filters in `raw` keep. */
export async function loadBandStats(band: LiveSeries, raw: SearchParams) {
  const tours = await bandTours(band.id);
  const query = bandStatsQuery(raw, tours);
  const [concerts, plays, songs] = await Promise.all([
    concertList(band.id, query.tour),
    bandSetlists(band.id, query.tour),
    songStats(liveScope(band.id, query.range, query.tour)),
  ]);
  return { tours, query, concerts, kept: keptBandData({ concerts, plays, songs }, query) };
}
