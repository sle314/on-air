import type { Translate } from "@/i18n/index";
import type { Tour } from "@/live/queries";
import type { DateRange } from "@/shared/date-range";
import { plainId, type SearchParams } from "@/shared/urls";
import { type Carried, carriedOf } from "@/show/show-table.helpers";

/** The address parameter naming a tour. */
export const TOUR_PARAM = "tour";

export type TourText = Translate<"tours.label" | "tours.all" | "tours.option">;

/** The picker's choices, each tour with its concerts and years; none for a band without. */
export function tourPickerView(tours: Tour[], t: TourText) {
  if (tours.length === 0) return null;
  return {
    param: TOUR_PARAM,
    label: t("tours.label"),
    allText: t("tours.all"),
    options: tours.map((tour) => ({
      value: String(tour.id),
      text: t("tours.option", { name: tour.name, count: tour.concerts, years: yearsOf(tour) }),
    })),
  };
}

function yearsOf(tour: Tour): string {
  const first = tour.firstDate.slice(0, 4);
  const last = tour.lastDate.slice(0, 4);
  return first === last ? first : `${first}–${last}`;
}

/** The tour the address picks, when it is one of the band's. */
export function pickedTour(carried: Carried, tours: Tour[]): number | undefined {
  const value = carried[TOUR_PARAM];
  const id = value === undefined ? null : plainId(value);
  return tours.some((tour) => tour.id === id) ? (id ?? undefined) : undefined;
}

/** A band tab's tour filter: the picker, when the band has tours, the parameter its table
 * carries, and the tour the table's address picks. */
export function tourFilterView(tours: Tour[], t: TourText) {
  return {
    picker: tourPickerView(tours, t),
    carry: [TOUR_PARAM],
    tourOf: (carried: Carried) => pickedTour(carried, tours),
  };
}

/** The tour an address picks, when it is one of the band's. */
export const tourInAddress = (raw: SearchParams, tours: Tour[]) =>
  pickedTour(carriedOf(raw, [TOUR_PARAM]), tours);

/** No date range: a band tab without date fields counts every concert. */
export const EVERY_DATE: DateRange = { from: null, to: null };
