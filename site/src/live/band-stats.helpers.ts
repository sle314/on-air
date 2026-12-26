import { type CountryFilter, parseCountries } from "@/countries/filter";
import { type CountryText, countrySummary, namedCountries } from "@/countries/names";
import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { keptByCountry } from "@/list/table";
import { keptConcerts } from "@/live/concert-filters.helpers";
import { CONCERT_TABLE } from "@/live/concerts.helpers";
import type { ConcertSummary, SetlistPlay, Tour } from "@/live/queries";
import { type TourText, tourInAddress, tourPickerView } from "@/live/tours.helpers";
import { type DateRange, parseDateRange } from "@/shared/date-range";
import type { SearchParams } from "@/shared/urls";
import type { AppliedFilter } from "@/stats/applied-filters.helpers";
import type { SongStat } from "@/stats/queries";

/** What a band's stats count: one tour or all, a stretch of dates, and countries. */
export interface BandStatsQuery {
  tour: number | undefined;
  range: DateRange;
  countries: CountryFilter;
}

export function bandStatsQuery(raw: SearchParams, tours: Tour[]): BandStatsQuery {
  return {
    tour: tourInAddress(raw, tours),
    range: parseDateRange(raw),
    countries: parseCountries(raw),
  };
}

/** A band stats page's address: `base` with the band, when the page names it, and the filters. */
export function bandStatsHref(base: string, band: string | null, query: BandStatsQuery): string {
  const search = bandStatsParams(band, query).toString();
  return search ? `${base}?${search}` : base;
}

/** The band, when named, and the filters, as a band stats address carries them. */
export function bandStatsParams(band: string | null, query: BandStatsQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (band) params.set("band", band);
  if (query.tour !== undefined) params.set("tour", String(query.tour));
  if (query.range.from) params.set("from", query.range.from);
  if (query.range.to) params.set("to", query.range.to);
  for (const code of query.countries.countries) params.append("country", code);
  if (query.countries.except) params.set("except", "1");
  return params;
}

/** The concerts, plays and songs the filters keep. The songs come counted over the dates and
 * tour; kept to countries too, each is counted again from the plays left. */
export function keptBandData(
  {
    concerts,
    plays,
    songs,
  }: { concerts: ConcertSummary[]; plays: SetlistPlay[]; songs: SongStat[] },
  query: BandStatsQuery,
) {
  const kept = keptByCountry(keptConcerts(concerts, query.range), query.countries, CONCERT_TABLE);
  const ids = new Set(kept.map((concert) => concert.id));
  const keptPlays = plays.filter((play) => ids.has(play.concert));
  if (query.countries.countries.length === 0) return { concerts: kept, plays: keptPlays, songs };
  const byRecording = new Map<string, SetlistPlay[]>();
  for (const play of keptPlays) {
    byRecording.set(play.recording, [...(byRecording.get(play.recording) ?? []), play]);
  }
  const recounted = songs.flatMap((song) => {
    const own = byRecording.get(song.recording);
    if (!own) return [];
    const dates = own.map((play) => play.date).sort();
    return [
      {
        ...song,
        plays: own.length,
        episodes: new Set(own.map((play) => play.concert)).size,
        firstAired: dates[0] ?? song.firstAired,
        lastAired: dates.at(-1) ?? song.lastAired,
      },
    ];
  });
  return { concerts: kept, plays: keptPlays, songs: recounted };
}

export type BandStatsText = Translate<
  | "liveStats.counted"
  | "liveStats.noConcerts"
  | "liveStats.tour"
  | "liveStats.clearTour"
  | "stats.from"
  | "stats.to"
  | "stats.countries"
  | `stats.clear.${"from" | "to" | "countries"}`
  | `stats.applied.${"from" | "to" | "remove" | "clearAll"}`
  | `stats.tab.${"highlights" | "played"}`
  | "stats.tabs"
> &
  TourText;

/** The filters of a band's stats, each with the address that drops it, the chips of those in
 * use, and the line saying what was counted. */
export function bandStatsView({
  base,
  band,
  artistSlug,
  query,
  tours,
  all,
  kept,
  known,
  tabs,
  t,
  tc,
}: {
  base: string;
  /** The band's slug, when the page's address names it. */
  band: string | null;
  /** The band's artist slug, which its highlights popovers find it by. */
  artistSlug: string;
  query: BandStatsQuery;
  tours: Tour[];
  /** Every concert of the tour, before dates and countries. */
  all: ConcertSummary[];
  kept: ConcertSummary[];
  known: number;
  /** The tab addresses, when the page has tabs. */
  tabs: { highlights: string; played: string; open: "highlights" | "played" } | null;
  t: BandStatsText;
  tc: CountryText;
}) {
  const without = (cleared: Partial<BandStatsQuery>) =>
    bandStatsHref(base, band, { ...query, ...cleared });
  const tourName = tours.find((tour) => tour.id === query.tour)?.name;
  const chip = (key: string, text: string, cleared: Partial<BandStatsQuery>): AppliedFilter => ({
    key,
    text,
    removeHref: without(cleared),
    removeLabel: t("stats.applied.remove", { filter: text }),
  });
  const applied = [
    tourName && chip("tour", t("liveStats.tour", { name: tourName }), { tour: undefined }),
    query.range.from &&
      chip("from", t("stats.applied.from", { date: airDate(query.range.from) }), {
        range: { ...query.range, from: null },
      }),
    query.range.to &&
      chip("to", t("stats.applied.to", { date: airDate(query.range.to) }), {
        range: { ...query.range, to: null },
      }),
    query.countries.countries.length > 0 &&
      chip("countries", countrySummary(query.countries, tc), {
        countries: { countries: [], except: false },
      }),
  ].filter((filter): filter is AppliedFilter => Boolean(filter));
  const offered = namedCountries(
    [
      ...all.flatMap((concert) => (concert.country ? [concert.country] : [])),
      ...query.countries.countries,
    ],
    tc,
  );
  const tourPicker = tourPickerView(tours, t);
  return {
    panelBase: bandStatsParams(artistSlug, query).toString(),
    tour: tourPicker
      ? {
          ...tourPicker,
          picked: query.tour === undefined ? null : String(query.tour),
          clear:
            query.tour === undefined
              ? undefined
              : { href: without({ tour: undefined }), label: t("liveStats.clearTour") },
        }
      : null,
    fromClear: query.range.from
      ? { href: without({ range: { ...query.range, from: null } }), label: t("stats.clear.from") }
      : undefined,
    toClear: query.range.to
      ? { href: without({ range: { ...query.range, to: null } }), label: t("stats.clear.to") }
      : undefined,
    countries:
      offered.length > 0
        ? {
            offered,
            clear:
              query.countries.countries.length > 0
                ? {
                    href: without({ countries: { countries: [], except: false } }),
                    label: t("stats.clear.countries"),
                  }
                : undefined,
          }
        : null,
    applied: {
      // The band's own page names the band already; a stats page picking any band chips it.
      bandChip: band !== null,
      shown: band !== null || applied.length > 0,
      filters: applied,
      clearAllHref:
        applied.length > 0
          ? bandStatsHref(base, band, {
              tour: undefined,
              range: { from: null, to: null },
              countries: { countries: [], except: false },
            })
          : null,
    },
    counted: t("liveStats.counted", { count: kept.length, known }),
    emptyNote: kept.length === 0 ? t("liveStats.noConcerts") : null,
    tabs: tabs && {
      label: t("stats.tabs"),
      tabs: (["highlights", "played"] as const).map((tab) => ({
        href: bandStatsHref(tabs[tab], band, query),
        text: t(`stats.tab.${tab}`),
        current: tab === tabs.open,
      })),
    },
  };
}
