import type { ArtistHub } from "@/artist/artist-hub";
import { artistJsonLd } from "@/artist/artist-seo";
import type { ArtistSong } from "@/artist/queries";
import type { FormerText } from "@/countries/names";
import type { Translate } from "@/i18n/index";
import { type RowMessage, songRow } from "@/list/rows";
import { keptConcerts } from "@/live/concert-filters.helpers";
import { concertTableView, type LiveText } from "@/live/live-page.helpers";
import { type PlayedLiveText, playedLiveRows } from "@/live/played-live.helpers";
import type { LivePerformance, Tour } from "@/live/queries";
import { type TourText, tourFilterView } from "@/live/tours.helpers";

/** A band's concerts when they are loaded, else the songs the radio played; the structured
 * data describes what the radio played either way. */
export function artistPageView({
  hub,
  songs,
  tours,
  covers = [],
  t,
  tc,
}: {
  hub: ArtistHub;
  songs: ArtistSong[];
  tours: Tour[];
  /** Its songs other bands played live. */
  covers?: LivePerformance[];
  t: Translate<RowMessage> & LiveText & TourText & PlayedLiveText;
  tc: FormerText;
}) {
  return {
    tab: hub.live ? ("concerts" as const) : null,
    jsonLd: hub.radio ? artistJsonLd(hub.radio, songs) : null,
    concerts: hub.live
      ? {
          id: hub.live.id,
          ...concertTableView(hub.live, t, tc),
          tours: tourFilterView(tours, t),
          narrow: keptConcerts,
        }
      : null,
    songRows: songs.map((song) => songRow(song, t)),
    coveredLive: covers.length > 0 ? playedLiveRows(covers, "song", t) : null,
  };
}
