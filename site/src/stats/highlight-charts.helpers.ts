import { monthName } from "@/i18n/format";
import type { MonthCount, YearAge } from "@/stats/airing-highlights";
import type { HighlightText, Opened } from "@/stats/highlight-lists.helpers";
import type { Decade, Share } from "@/stats/highlights";
import { percentOf } from "@/stats/percent";

/** Up to this many months, each is named under its bar; past it, only each January is. */
const NAMED_MONTHS = 12;

/** The largest shares get a colour of their own; the rest are counted together as others. */
const SERIES = [1, 2, 3, 4, 5] as const;

/** A share's colour, or null for the others' one. */
export type Series = (typeof SERIES)[number] | null;

export interface Bar {
  key: string;
  /** Under the bar, e.g. "80s". */
  short: string;
  /** Its full name, e.g. "1980s", for the table screen readers get. */
  name: string;
  /** Shown on hover, e.g. "1980s: 12 airings". */
  title: string;
  /** Printed on the bar, when its height alone says too little, e.g. "14 yrs". */
  shown?: string;
  value: number;
  opens?: Opened;
}

/** Widths are of the shares' sum when it passes 100%, as a song can count for several countries. */
export function sharesView(listed: Share[], t: HighlightText, opens?: (share: Share) => Opened) {
  const total = Math.max(
    1,
    listed.reduce((sum, entry) => sum + entry.share, 0),
  );
  const others = listed.slice(SERIES.length).reduce((sum, entry) => sum + entry.share, 0);
  const percent = (share: number) => t("share", percentOf(share));
  const width = (share: number) => `${(share / total) * 100}%`;
  return {
    segments: [
      ...listed.slice(0, SERIES.length).map((entry, index) => ({
        key: entry.name,
        width: width(entry.share),
        series: SERIES[index] ?? null,
        title: t("namedShare", { name: entry.name, share: percent(entry.share) }),
      })),
      ...(others > 0
        ? [
            {
              key: "others",
              width: width(others),
              series: null,
              title: t("otherShare", { share: percent(others) }),
            },
          ]
        : []),
    ],
    entries: listed.map((entry, index) => ({
      name: entry.name,
      series: SERIES[index] ?? null,
      value: percent(entry.share),
      opens: opens?.(entry),
    })),
  };
}

/** Heights are of the tallest bar; only a bar above zero opens. */
export function barsView(bars: Bar[]) {
  const most = Math.max(...bars.map((bar) => bar.value));
  return bars.map((bar) => ({
    ...bar,
    shown: bar.shown ?? null,
    height: most > 0 ? `${(bar.value / most) * 100}%` : "0%",
    opens: bar.opens && bar.value > 0 ? bar.opens : null,
  }));
}

export const decadeBars = (
  found: Decade[],
  t: HighlightText,
  opens: (decade: Decade) => Opened,
): Bar[] =>
  found.map((decade) => ({
    opens: opens(decade),
    key: String(decade.start),
    short: t("decade", { start: String(decade.start % 100).padStart(2, "0") }),
    name: t("decade", { start: String(decade.start) }),
    title: t("decadePlays", { start: String(decade.start), count: decade.plays }),
    value: decade.plays,
  }));

export const monthBars = (
  found: MonthCount[],
  t: HighlightText,
  opens?: (month: string, name: string) => Opened,
): Bar[] =>
  found.map(({ month, songs }, index) => ({
    opens: opens?.(month, monthName(month)),
    key: month,
    short:
      found.length <= NAMED_MONTHS
        ? monthName(month, true)
        : index === 0 || month.endsWith("-01")
          ? month.slice(0, 4)
          : "",
    name: monthName(month),
    title: t("monthNewcomers", { month: monthName(month), count: songs }),
    value: songs,
  }));

export const ageBars = (
  found: YearAge[],
  t: HighlightText,
  opens?: (year: number) => Opened,
): Bar[] =>
  found.map(({ year, age }) => ({
    opens: opens?.(year),
    key: String(year),
    short: String(year),
    name: String(year),
    title: t("yearAge", { year: String(year), age }),
    // Ages differ by a year or two, which heights alone hardly show.
    shown: t("ageShort", { age }),
    value: age,
  }));
