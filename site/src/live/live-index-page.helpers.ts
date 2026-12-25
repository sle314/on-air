import type { FormerText } from "@/countries/names";
import { artistFavorite } from "@/favorites/favorites.helpers";
import type { Translate } from "@/i18n/index";
import type { ListRow } from "@/list/rows";
import { PAGE_SIZES } from "@/list/table";
import {
  keptConcerts,
  knownOnly,
  SETLIST_PARAM,
  type SetlistText,
  setlistToggle,
  WENT_PARAM,
} from "@/live/concert-filters.helpers";
import { concertRow, type LiveText, liveFacts, spoken } from "@/live/live-page.helpers";
import type { BandConcert, LiveSeries } from "@/live/queries";
import type { DateRange } from "@/shared/date-range";
import { artistPath, LIVE_PATH, plainId } from "@/shared/urls";
import type { Carried } from "@/show/show-table.helpers";

/** The address parameter keeping the Live page's concerts to one band, by its series id. */
export const BAND_PARAM = "band";

/** The band list's own page and page size, apart from the concert table's. */
export const BAND_PAGE_PARAM = "bandpage";
export const BAND_SIZE_PARAM = "bandsize";

export type LiveIndexText = LiveText &
  SetlistText &
  Translate<"liveIndex.empty" | "liveIndex.bandLabel" | "liveIndex.allBands">;

/** A band, with its photo, linking its page, with its concerts' facts. */
export function bandRow(band: LiveSeries, t: LiveText): ListRow {
  return {
    key: `band-${band.id}`,
    href: artistPath(band.artistSlug),
    title: band.name,
    detail: liveFacts(band, t),
    image: band.imageUrl,
    portrait: true,
    favorite: artistFavorite({ slug: band.artistSlug, name: band.name }),
  };
}

/** A concert among every band's: titled by its date and band, with the band's photo. */
export function bandConcertRow(concert: BandConcert, t: LiveText, tc: FormerText): ListRow {
  const { concert: mark, favorite, ...row } = concertRow(concert, concert.artistSlug, t, tc);
  // Two bands may play one place on one day.
  const name = spoken(concert.bandName, mark?.name);
  return {
    ...row,
    concert: mark && { ...mark, name },
    favorite: favorite && { ...favorite, name },
    title: t("live.bandConcert", { date: row.title, band: concert.bandName }),
    image: concert.imageUrl,
    portrait: true,
  };
}

/** The Live page: every band with its concerts' facts, then every concert of them all in one
 * paged table, which a picker keeps to one band once there are several. */
export function liveIndexPageView({
  bands,
  t,
  tc,
}: {
  bands: LiveSeries[];
  t: LiveIndexText;
  tc: FormerText;
}) {
  return {
    empty: bands.length === 0,
    emptyText: t("liveIndex.empty"),
    // The first page, drawn ahead while the request's own page loads.
    bandRows: bands.slice(0, PAGE_SIZES[0]).map((band) => bandRow(band, t)),
    concerts: {
      pickers:
        bands.length > 1
          ? [
              {
                param: BAND_PARAM,
                label: t("liveIndex.bandLabel"),
                allText: t("liveIndex.allBands"),
                options: bands.map((band) => ({ value: String(band.id), text: band.name })),
              },
            ]
          : [],
      toggle: setlistToggle(totals(bands), t),
      base: LIVE_PATH,
      carry: [BAND_PARAM, SETLIST_PARAM, WENT_PARAM, BAND_PAGE_PARAM, BAND_SIZE_PARAM],
      bandOf: (carried: Carried) => pickedBand(carried, bands),
      narrow: (rows: BandConcert[], range: DateRange, carried: Carried) =>
        keptConcerts(rows, range, { known: knownOnly(carried) }),
      toRow: (concert: BandConcert) => bandConcertRow(concert, t, tc),
      sortLabels: { newest: t("table.sorts.newest"), oldest: t("table.sorts.oldest") },
      emptyText: t("live.empty"),
    },
  };
}

function totals(bands: LiveSeries[]) {
  return {
    known: bands.reduce((sum, band) => sum + band.known, 0),
    concerts: bands.reduce((sum, band) => sum + band.concerts, 0),
  };
}

function pickedBand(carried: Carried, bands: LiveSeries[]): number | undefined {
  const value = carried[BAND_PARAM];
  const id = value === undefined ? null : plainId(value);
  return bands.some((band) => band.id === id) ? (id ?? undefined) : undefined;
}
