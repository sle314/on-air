import type { ReactNode } from "react";

export interface Figure {
  label: string;
  value: string;
  note?: string;
}

/** Where a glance's charts go: one shares the figures' row, two or more get a row below. */
export function glanceView(beside: ReactNode[] | ReactNode) {
  const charts = (Array.isArray(beside) ? beside : [beside]).filter(Boolean);
  const sharesRow = charts.length === 1;
  return {
    sharesRow,
    aside: sharesRow ? charts[0] : null,
    below: charts.length > 1 ? charts : null,
  };
}
