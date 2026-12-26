import type { ArtistHub } from "@/artist/artist-hub";
import { artistJsonLd } from "@/artist/artist-seo";
import type { ArtistSong } from "@/artist/queries";
import type { FormerText } from "@/countries/names";
import type { Translate } from "@/i18n/index";
import { type RowMessage, songRow } from "@/list/rows";
import { CITY_PARAM, type CityText, cityPickerView, pickedCity } from "@/live/cities.helpers";
import {
  hidesUnknown,
  keptConcerts,
  SETLIST_PARAM,
  type SetlistText,
  setlistToggle,
  WENT_PARAM,
} from "@/live/concert-filters.helpers";
import { concertTableView, type LiveText } from "@/live/concerts.helpers";
import { type PlayedLiveText, playedLiveRows } from "@/live/played-live.helpers";
import type { BandCity, ConcertSummary, LivePerformance, LiveSeries, Tour } from "@/live/queries";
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
  t: Translate<RowMessage> & LiveText & TourText & CityText & SetlistText & PlayedLiveText;
  tc: FormerText;
}) {
  return {
    tab: hub.live ? ("concerts" as const) : null,
    jsonLd: hub.radio ? artistJsonLd(hub.radio, songs) : null,
    concerts: hub.live
      ? {
          id: hub.live.id,
          ...concertTableView(hub.live, t, tc),
          ...concertFilters(hub.live, tours, cities, t, tc),
        }
      : null,
    songRows: songs.map((song) => songRow(song, t)),
    coveredLive: covers.length > 0 ? playedLiveRows(covers, "song", t) : null,
  };
}

/** The tour picks which cached list loads; the town, setlist and dates narrow it in memory. */
function concertFilters(
  band: LiveSeries,
  tours: Tour[],
  cities: BandCity[],
  t: TourText & CityText & SetlistText,
  tc: FormerText,
) {
  return {
    pickers: [tourPickerView(tours, t), cityPickerView(cities, t, tc)].filter(
      (picker) => picker !== null,
    ),
    toggle: setlistToggle(band, t),
    carry: [TOUR_PARAM, CITY_PARAM, SETLIST_PARAM, WENT_PARAM],
    tourOf: (carried: Carried) => pickedTour(carried, tours),
    narrow: (rows: ConcertSummary[], range: DateRange, carried: Carried) =>
      keptConcerts(rows, range, {
        cityId: pickedCity(carried, cities),
        known: hidesUnknown(carried),
      }),
  };
}
