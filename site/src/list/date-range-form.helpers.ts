import type { DateRange } from "@/shared/date-range";

/** Keyed by their values, so the inputs show the range a link moved to, not the one typed. */
export const dateRangeFormView = (keep: { name: string; value: string }[], range: DateRange) => ({
  kept: keep.map((field) => ({ ...field, key: `${field.name}=${field.value}` })),
  from: { value: range.from ?? "", key: `from-${range.from}` },
  to: { value: range.to ?? "", key: `to-${range.to}` },
});
