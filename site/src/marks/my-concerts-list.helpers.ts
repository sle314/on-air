import { MINE_HEADING, MINE_PATH } from "@/account/mine.helpers";
import type { FormerText } from "@/countries/names";
import type { Translate } from "@/i18n/index";
import type { ListRow } from "@/list/rows";
import { keptConcerts } from "@/live/concert-filters.helpers";
import type { ConcertTableView } from "@/live/concert-table";
import type { LiveText } from "@/live/concerts.helpers";
import { BAND_PARAM, bandConcertRow } from "@/live/live-index-page.helpers";
import type { BandConcert } from "@/live/queries";
import { type DeleteAccountText, deleteAccountLabels } from "@/marks/delete-account.helpers";
import type { MarkedConcerts } from "@/marks/my-concerts";
import { markedBands } from "@/marks/my-concerts.helpers";
import type { DateRange } from "@/shared/date-range";
import { LIVE_PATH } from "@/shared/urls";
import { type Carried, pickedId } from "@/show/show-table.helpers";

export type MyConcertsListText = Translate<
  | "myConcerts.empty"
  | "myConcerts.add"
  | "myConcerts.bandLabel"
  | "myConcerts.bandOption"
  | "liveIndex.allBands"
> &
  LiveText &
  DeleteAccountText;

/** Where focus goes when the row that had it is unmarked away. */
export const FOCUS_AFTER_LIST_UNMARK = [MINE_HEADING] as const;

/** My concerts as a list: every concert the visitor marked, of every band, in the concert
 * table with its filters, a band picker once there are several; each row unmarked from there. */
export function myConcertsListView({
  marked,
  t,
  tc,
}: {
  marked: MarkedConcerts;
  t: MyConcertsListText;
  tc: FormerText;
}) {
  const bands = markedBands(marked.series, marked.concerts);
  const series = bands.map((seen) => seen.band);
  const table: ConcertTableView<BandConcert> = {
    pickers:
      bands.length > 1
        ? [
            {
              param: BAND_PARAM,
              label: t("myConcerts.bandLabel"),
              allText: t("liveIndex.allBands"),
              options: bands.map((seen) => ({
                value: String(seen.band.id),
                text: t("myConcerts.bandOption", { band: seen.band.name, count: seen.count }),
              })),
            },
          ]
        : [],
    ownOnly: true,
    base: MINE_PATH,
    carry: [BAND_PARAM],
    narrow: (rows: BandConcert[], range: DateRange) => keptConcerts(rows, range),
    toRow: (concert: BandConcert) => markedRow(concert, t, tc),
    sortLabels: { newest: t("table.sorts.newest"), oldest: t("table.sorts.oldest") },
    emptyText: t("live.empty"),
  };
  return {
    empty: marked.concerts.length === 0,
    emptyText: t("myConcerts.empty"),
    table,
    rows: async (carried: Carried) => {
      const band = pickedId(carried, BAND_PARAM, series);
      return band === undefined
        ? marked.concerts
        : marked.concerts.filter((concert) => concert.seriesId === band);
    },
    add: { href: LIVE_PATH, text: t("myConcerts.add") },
    deleteLabels: deleteAccountLabels(t),
  };
}

function markedRow(concert: BandConcert, t: LiveText, tc: FormerText): ListRow {
  const row = bandConcertRow(concert, t, tc);
  return { ...row, concert: row.concert && { ...row.concert, unmark: true } };
}
