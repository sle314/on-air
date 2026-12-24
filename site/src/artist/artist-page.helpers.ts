import type { ArtistHub } from "@/artist/artist-hub";
import { artistJsonLd } from "@/artist/artist-seo";
import type { ArtistSong } from "@/artist/queries";
import type { FormerText } from "@/countries/names";
import type { Translate } from "@/i18n/index";
import { type RowMessage, songRow } from "@/list/rows";
import { CITY_PARAM, type CityText, cityPickerView, pickedCity } from "@/live/cities.helpers";
import { keptConcerts } from "@/live/concert-filters.helpers";
import { concertTableView, type LiveText } from "@/live/live-page.helpers";
import { type PlayedLiveText, playedLiveRows } from "@/live/played-live.helpers";
import type { BandCity, ConcertSummary, LivePerformance, Tour } from "@/live/queries";
import { pickedTour, TOUR_PARAM, type TourText, tourPickerView } from "@/live/tours.helpers";
import type { DateRange } from "@/shared/date-range";
import type { Carried } from "@/show/show-table.helpers";

/** A band's concerts when they are loaded, else the songs the radio played; the structured
 * data describes what the radio played either way. */
export function artistPageView({
  hub,
  songs,
  tours,
  cities = [],
  covers = [],
  t,
  tc,
}: {
  hub: ArtistHub;
  songs: ArtistSong[];
  tours: Tour[];
  cities?: BandCity[];
  /** Its songs other bands played live. */
  covers?: LivePerformance[];
  t: Translate<RowMessage> & LiveText & TourText & CityText & PlayedLiveText;
  tc: FormerText;
}) {
  return {
    tab: hub.live ? ("concerts" as const) : null,
    jsonLd: hub.radio ? artistJsonLd(hub.radio, songs) : null,
    concerts: hub.live
      ? {
          id: hub.live.id,
          ...concertTableView(hub.live, t, tc),
          ...concertFilters(tours, cities, t, tc),
        }
      : null,
    songRows: songs.map((song) => songRow(song, t)),
    coveredLive: covers.length > 0 ? playedLiveRows(covers, "song", t) : null,
  };
}

/** The tour picks which cached list loads; the town and dates narrow it in memory. */
function concertFilters(tours: Tour[], cities: BandCity[], t: TourText & CityText, tc: FormerText) {
  return {
    pickers: [tourPickerView(tours, t), cityPickerView(cities, t, tc)].filter(
      (picker) => picker !== null,
    ),
    carry: [TOUR_PARAM, CITY_PARAM],
    tourOf: (carried: Carried) => pickedTour(carried, tours),
    narrow: (rows: ConcertSummary[], range: DateRange, carried: Carried) =>
      keptConcerts(rows, range, { cityId: pickedCity(carried, cities) }),
  };
}
