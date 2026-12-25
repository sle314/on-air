import { MINE_HEADING } from "@/account/mine.helpers";
import type { FormerText } from "@/countries/names";
import { allOfList } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { locale } from "@/i18n/index";
import type { ListRow } from "@/list/rows";
import { concertsPerYear } from "@/live/band-highlights";
import { yearBars } from "@/live/band-highlights.helpers";
import { BAND_PARAM } from "@/live/live-index-page.helpers";
import { concertRow, type LiveText } from "@/live/live-page.helpers";
import type { BandConcert, LiveSeries } from "@/live/queries";
import { type DeleteAccountText, deleteAccountLabels } from "@/marks/delete-account.helpers";
import { type MyListText, myBandLists } from "@/marks/my-band-lists.helpers";
import type { MyConcerts, SeenBand } from "@/marks/my-concerts";
import {
  concertsByYear,
  type Heard,
  heardSongs,
  longestWait,
  toursSeen,
  waitIn,
} from "@/marks/my-stats.helpers";
import { artistPath, LIVE_PATH } from "@/shared/urls";
import type { Figure } from "@/stats/highlight-layout.helpers";
import { percentOf } from "@/stats/percent";

type Key =
  | "glance"
  | "concerts"
  | "songs"
  | "countries"
  | "cities"
  | "coverage"
  | "coverageValue"
  | "coverageNote"
  | "toursSeen"
  | "wait"
  | "waitDays"
  | "waitMonths"
  | "waitYears"
  | "perYear"
  | "perYearNote"
  | "yearColumn"
  | "concertsColumn"
  | "allYears"
  | "allYearsNote"
  | "yours"
  | "add"
  | "concertCount"
  | "empty"
  | "bandLabel"
  | "bandOption"
  | "noSetlists";

export type MyConcertsText = Translate<`myConcerts.${Key}`> &
  MyListText &
  LiveText &
  DeleteAccountText;

const YOURS_HEADING = "your-concerts";

/** Where focus goes when the row that had it is unmarked away: the list, or the page once the
 * list is gone. */
export const FOCUS_AFTER_UNMARK = [YOURS_HEADING, MINE_HEADING] as const;
// More than a screenful of concerts waits for "Show all".
const YOURS_SHOWN = 20;

export interface MarkedBand {
  band: LiveSeries;
  count: number;
}

/** The bands the visitor marked a concert of, the most marked first. */
export function markedBands(series: LiveSeries[], concerts: BandConcert[]): MarkedBand[] {
  const counts = new Map<number, number>();
  for (const concert of concerts) {
    counts.set(concert.seriesId, (counts.get(concert.seriesId) ?? 0) + 1);
  }
  return series
    .flatMap((band) => {
      const count = counts.get(band.id);
      return count ? [{ band, count }] : [];
    })
    .toSorted((a, b) => b.count - a.count || a.band.name.localeCompare(b.band.name, locale));
}

/** The band the address names exactly as its option value does, else the most marked. */
export function pickedBand(bands: MarkedBand[], requested: string | null): MarkedBand | null {
  return bands.find((marked) => String(marked.band.id) === requested) ?? bands[0] ?? null;
}

export type PickedMarks = Omit<MyConcerts, "picked"> & { picked: LiveSeries | null };

/** The visitor's marked concerts kept to one band, with every marked band to pick from. */
export function pickFromMarks(
  series: LiveSeries[],
  concerts: BandConcert[],
  requested: string | null,
): PickedMarks {
  const bands = markedBands(series, concerts);
  const picked = pickedBand(bands, requested)?.band ?? null;
  return {
    pickedConcerts: concerts.filter((concert) => concert.seriesId === picked?.id),
    marked: concerts,
    bands,
    picked,
  };
}

/** My concerts: the picked band's part (figures, then ranked lists, each only when it has
 * something to say), null with no marks, and the add and delete links below it. */
export function myConcertsView({
  mine,
  t,
  tc,
}: {
  mine: MyConcerts;
  t: MyConcertsText;
  tc: FormerText;
}) {
  const { picked } = mine;
  const common = {
    deleteLabels: deleteAccountLabels(t),
    add: { href: LIVE_PATH, text: t("myConcerts.add") },
    emptyText: t("myConcerts.empty"),
  };
  if (!picked) return { ...common, years: null, band: null };
  return { ...common, years: allYears(mine, t), band: bandView(mine, picked, t, tc) };
}

/** The visitor's concerts of every band by year, the latest first, with the bands of each; only
 * when they saw more than one band, as one band's years are in its own part. */
function allYears(mine: MyConcerts, t: MyConcertsText) {
  if (mine.bands.length < 2) return null;
  return {
    key: "allYears",
    title: t("myConcerts.allYears"),
    note: t("myConcerts.allYearsNote"),
    entries: concertsByYear(mine.marked).map((year) => ({
      key: String(year.year),
      href: null,
      name: String(year.year),
      detail: allOfList(year.bands),
      value: t("myConcerts.concertCount", { count: year.concerts }),
    })),
  };
}

export type MarkedBandView = ReturnType<typeof bandView>;

function bandView(mine: MyConcerts, seen: SeenBand, t: MyConcertsText, tc: FormerText) {
  const { pickedConcerts: concerts, bands } = mine;
  const { band } = seen;
  const marked = new Set(concerts.map((concert) => concert.id));
  const heard = heardSongs(seen, marked);
  const noSetlists = concerts.every((concert) => concert.songs === 0);
  return {
    picker:
      bands.length > 1
        ? {
            param: BAND_PARAM,
            label: t("myConcerts.bandLabel"),
            picked: String(band.id),
            options: bands.map((marked) => ({
              value: String(marked.band.id),
              text: t("myConcerts.bandOption", { band: marked.band.name, count: marked.count }),
            })),
          }
        : null,
    id: band.id,
    name: band.name,
    href: artistPath(band.artistSlug),
    yours: {
      title: t("myConcerts.yours", { band: band.name }),
      headingId: YOURS_HEADING,
      rows: concerts.map((concert) => yourConcert(concert, t, tc)),
      shown: YOURS_SHOWN,
    },
    glanceTitle: t("myConcerts.glance"),
    figures: figuresOf(concerts, heard, seen.songs.length, noSetlists, t),
    years: yearsOf(concerts, t),
    noSetlists: noSetlists ? t("myConcerts.noSetlists", { band: band.name }) : null,
    lists: myBandLists({ seen, concerts, heard, t }),
  };
}

/** A concert on the visitor's own list: its row, unmarked from there. */
function yourConcert(concert: BandConcert, t: LiveText, tc: FormerText): ListRow {
  const row = concertRow(concert, concert.artistSlug, t, tc);
  return { ...row, concert: row.concert && { ...row.concert, unmark: true } };
}

function figuresOf(
  concerts: BandConcert[],
  heard: Heard[],
  /** How many songs the band has played live in all. */
  catalogue: number,
  noSetlists: boolean,
  t: MyConcertsText,
): Figure[] {
  const countries = new Set(concerts.flatMap((concert) => concert.country ?? []));
  const cities = new Set(concerts.flatMap((concert) => concert.cityId ?? []));
  const tours = toursSeen(concerts).length;
  const wait = longestWait(concerts.map((concert) => concert.date));
  return [
    { label: t("myConcerts.concerts"), value: String(concerts.length) },
    ...(noSetlists
      ? []
      : [
          { label: t("myConcerts.songs"), value: String(heard.length) },
          {
            label: t("myConcerts.coverage"),
            value: t("myConcerts.coverageValue", percentOf(heard.length / catalogue)),
            note: t("myConcerts.coverageNote", { count: catalogue }),
          },
        ]),
    { label: t("myConcerts.countries"), value: String(countries.size) },
    { label: t("myConcerts.cities"), value: String(cities.size) },
    ...(tours > 0 ? [{ label: t("myConcerts.toursSeen"), value: String(tours) }] : []),
    ...(wait === null ? [] : [{ label: t("myConcerts.wait"), value: waitText(wait, t) }]),
  ];
}

function waitText(wait: { from: string; to: string }, t: MyConcertsText): string {
  const { unit, count } = waitIn(wait);
  return unit === "days"
    ? t("myConcerts.waitDays", { count })
    : unit === "months"
      ? t("myConcerts.waitMonths", { count })
      : t("myConcerts.waitYears", { count });
}

/** The visitor's concerts of a band by year, as bars from their first year to their last; none
 * until they span two years. */
function yearsOf(concerts: BandConcert[], t: MyConcertsText) {
  const years = concertsPerYear(concerts);
  return years.length < 2
    ? null
    : {
        title: t("myConcerts.perYear"),
        note: t("myConcerts.perYearNote"),
        column: t("myConcerts.yearColumn"),
        valueColumn: t("myConcerts.concertsColumn"),
        bars: yearBars(years, (count) => t("myConcerts.concertCount", { count })),
      };
}
