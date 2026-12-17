import { cn } from "@/shared/utils";
import { Entry, type HighlightText, type Opened, Ranked } from "@/stats/highlight-lists";
import type { Decade, Share } from "@/stats/highlights";
import { PanelDetails } from "@/stats/panel-details";
import { percentOf } from "@/stats/percent";

/** The largest shares get a colour of their own; the rest are counted together as others. */
const SERIES = ["bg-series-1", "bg-series-2", "bg-series-3", "bg-series-4", "bg-series-5"];
const OTHERS = "bg-muted-foreground/40";

/** One bar split by share, the largest few in colour and the rest together, above the list
 * that names them. Its widths are of the shares' sum when they add up past the whole, as
 * countries do, since a song can count for more than one. */
export function Shares({ shares: listed, t }: { shares: Share[]; t: HighlightText }) {
  const total = Math.max(
    1,
    listed.reduce((sum, entry) => sum + entry.share, 0),
  );
  const others = listed.slice(SERIES.length).reduce((sum, entry) => sum + entry.share, 0);
  const percent = (share: number) => t("share", percentOf(share));
  const segments = [
    ...listed.slice(0, SERIES.length).map((entry, index) => ({
      key: entry.name,
      share: entry.share,
      colour: SERIES[index],
      title: t("namedShare", { name: entry.name, share: percent(entry.share) }),
    })),
    ...(others > 0
      ? [
          {
            key: "others",
            share: others,
            colour: OTHERS,
            title: t("otherShare", { share: percent(others) }),
          },
        ]
      : []),
  ];
  return (
    <div className="space-y-3">
      <div className="flex h-3 gap-0.5 overflow-hidden rounded bg-muted" aria-hidden>
        {segments.map((segment) => (
          <div
            key={segment.key}
            title={segment.title}
            className={cn("h-full first:rounded-l last:rounded-r", segment.colour)}
            style={{ width: `${(segment.share / total) * 100}%` }}
          />
        ))}
      </div>
      <Ranked>
        {listed.map((entry, index) => (
          <Entry
            key={entry.name}
            name={
              <span className="flex min-w-0 items-start gap-2">
                <span
                  aria-hidden
                  className={cn("mt-1 size-2.5 shrink-0 rounded-sm", SERIES[index] ?? OTHERS)}
                />
                <span>{entry.name}</span>
              </span>
            }
            value={percent(entry.share)}
          />
        ))}
      </Ranked>
    </div>
  );
}

export interface Bar {
  key: string;
  /** Under the bar, e.g. "80s". */
  short: string;
  /** Its full name, e.g. "1980s", for the table screen readers get. */
  name: string;
  /** Shown on hover, e.g. "1980s: 12 airings". */
  title: string;
  value: number;
  opens?: Opened;
}

/** Bars of airings, their height their count; the table beside them is for screen readers. */
export function Bars({ bars, column, t }: { bars: Bar[]; column: string; t: HighlightText }) {
  const most = Math.max(...bars.map((bar) => bar.value));
  return (
    <>
      <div className="flex h-28 items-end gap-0.5">
        {bars.map((bar) => {
          const drawn = (
            <>
              <span className="flex w-full flex-1 items-end">
                <span
                  className="mx-auto block w-full max-w-8 rounded-t bg-primary/70 group-hover:bg-primary group-data-popup-open:bg-primary"
                  style={{ height: `${(bar.value / most) * 100}%` }}
                />
              </span>
              <span className="pt-1 text-center text-[10px] text-muted-foreground">
                {bar.short}
              </span>
            </>
          );
          const className = "group flex h-full min-w-0 flex-1 flex-col";
          return bar.opens && bar.value > 0 ? (
            <PanelDetails
              key={bar.key}
              trigger={drawn}
              title={bar.opens.title}
              subject={bar.opens.subject}
              label={bar.title}
              className={className}
            />
          ) : (
            <div key={bar.key} className={className} title={bar.title} aria-hidden>
              {drawn}
            </div>
          );
        })}
      </div>
      <table className="sr-only">
        <thead>
          <tr>
            <th>{column}</th>
            <th>{t("airingsColumn")}</th>
          </tr>
        </thead>
        <tbody>
          {bars.map((bar) => (
            <tr key={bar.key}>
              <td>{bar.name}</td>
              <td>{bar.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export const decadeBars = (
  found: Decade[],
  t: HighlightText,
  opens?: (decade: Decade) => Opened,
): Bar[] =>
  found.map((decade) => ({
    opens: opens?.(decade),
    key: String(decade.start),
    short: t("decade", { start: String(decade.start % 100).padStart(2, "0") }),
    name: t("decade", { start: String(decade.start) }),
    title: t("decadePlays", { start: String(decade.start), count: decade.plays }),
    value: decade.plays,
  }));
