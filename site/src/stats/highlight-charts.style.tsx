import type { ReactNode } from "react";
import { cn } from "@/shared/utils";
import type { Series } from "@/stats/highlight-charts.helpers";

const SERIES_COLOURS = {
  1: "bg-series-1",
  2: "bg-series-2",
  3: "bg-series-3",
  4: "bg-series-4",
  5: "bg-series-5",
};
const OTHERS_COLOUR = "bg-muted-foreground/40";

const colourOf = (series: Series) => (series === null ? OTHERS_COLOUR : SERIES_COLOURS[series]);

export function SharesStack({ children }: { children: ReactNode }) {
  return <div className="space-y-3">{children}</div>;
}

export function ShareBar({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-3 gap-0.5 overflow-hidden rounded bg-muted" aria-hidden>
      {children}
    </div>
  );
}

export function ShareSegment({
  series,
  title,
  width,
}: {
  series: Series;
  title: string;
  width: string;
}) {
  return (
    <div
      title={title}
      className={cn("h-full first:rounded-l last:rounded-r", colourOf(series))}
      style={{ width }}
    />
  );
}

export function ShareName({ children }: { children: ReactNode }) {
  return <span className="flex min-w-0 items-start gap-2">{children}</span>;
}

export function Swatch({ series }: { series: Series }) {
  return <span aria-hidden className={cn("mt-1 size-2.5 shrink-0 rounded-sm", colourOf(series))} />;
}

export function BarColumns({ children }: { children: ReactNode }) {
  return (
    <div data-bars className="flex h-28 items-end justify-center gap-0.5">
      {children}
    </div>
  );
}

export function BarTrack({ children }: { children: ReactNode }) {
  return <span className="flex w-full flex-1 items-end">{children}</span>;
}

export function BarFill({ height }: { height: string }) {
  return (
    <span
      className="mx-auto block w-full max-w-8 rounded-t bg-(--bar,var(--primary))/70 group-hover:bg-(--bar,var(--primary)) group-data-popup-open:bg-(--bar,var(--primary))"
      style={{ height }}
    />
  );
}

/** Every bar has one, empty or not, so all are drawn in the same height; a year under a
 * narrow month's bar runs past it into its unlabelled neighbours. */
export function BarLabel({ children }: { children: string }) {
  return (
    <span className="h-4 shrink-0 whitespace-nowrap pt-1 text-center text-[10px] leading-none text-muted-foreground">
      {children}
    </span>
  );
}

export function BarValue({ children }: { children: string }) {
  return (
    <span className="h-4 shrink-0 whitespace-nowrap text-center text-[10px] text-muted-foreground tabular-nums">
      {children}
    </span>
  );
}

/** A bar with nothing to open, laid out as an opening one's trigger is. */
export function QuietBar({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="group flex h-full min-w-0 max-w-10 flex-1 flex-col" title={title} aria-hidden>
      {children}
    </div>
  );
}

export function BarsTable({ children }: { children: ReactNode }) {
  return <table className="sr-only">{children}</table>;
}
