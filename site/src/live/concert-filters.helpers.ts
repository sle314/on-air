import type { Translate } from "@/i18n/index";
import type { ConcertSummary } from "@/live/queries";
import type { DateRange } from "@/shared/date-range";
import type { Carried } from "@/show/show-table.helpers";

/** The address parameter keeping concerts to those with a known setlist. */
export const SETLIST_PARAM = "setlist";
export const KNOWN_SETLIST = "known";

export type SetlistText = Translate<"live.knownOnly" | "live.everyConcert">;

/** Whether the address keeps to concerts with a known setlist; any other value is ignored. */
export const knownOnly = (carried: Carried) => carried[SETLIST_PARAM] === KNOWN_SETLIST;

/** A link turning the known-setlist filter on and off, offered only when some concerts have a
 * known setlist and some don't. */
export function setlistToggle(
  { known, concerts }: { known: number; concerts: number },
  t: SetlistText,
) {
  return {
    offered: known > 0 && known < concerts,
    param: SETLIST_PARAM,
    value: KNOWN_SETLIST,
    askText: t("live.knownOnly"),
    clearText: t("live.everyConcert"),
  };
}

/** The concerts a page's filters keep, both ends of the range included. */
export function keptConcerts<Row extends ConcertSummary>(
  rows: Row[],
  range: DateRange,
  { cityId, known = false }: { cityId?: number; known?: boolean } = {},
): Row[] {
  return rows.filter(
    (concert) =>
      (range.from === null || concert.date >= range.from) &&
      (range.to === null || concert.date <= range.to) &&
      (cityId === undefined || concert.cityId === cityId) &&
      (!known || concert.songs > 0),
  );
}
