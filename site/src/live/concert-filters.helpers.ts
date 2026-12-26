import type { Translate } from "@/i18n/index";
import type { ToggleChoice } from "@/live/address.helpers";
import type { ConcertSummary } from "@/live/queries";
import { type DateRange, withinRange } from "@/shared/date-range";
import type { Carried } from "@/show/show-table.helpers";

/** The address parameter bringing back the concerts whose setlist isn't known, hidden by default. */
export const SETLIST_PARAM = "setlist";
const EVERY_SETLIST = "all";

export type SetlistText = Translate<"live.withUnknown">;

/** The address parameter keeping concerts to those the signed-in visitor went to. */
export const WENT_PARAM = "went";
const WENT = "1";

export type WentText = Translate<"live.wentOnly">;

/** Whether the address asks for only the concerts the visitor went to. */
export const wentOnly = (carried: Carried) => carried[WENT_PARAM] === WENT;

/** A tick box turning the went-to filter on and off, for a signed-in visitor only. */
export function wentToggle(signedIn: boolean, t: WentText): ToggleChoice | null {
  return signedIn
    ? {
        offered: true,
        param: WENT_PARAM,
        value: WENT,
        label: t("live.wentOnly"),
      }
    : null;
}

/** Whether the address hides the concerts with no known setlist: unless it asks for every one. */
export const hidesUnknown = (carried: Carried) => carried[SETLIST_PARAM] !== EVERY_SETLIST;

/** A tick box showing the concerts with no known setlist too, offered only when some concerts have a
 * known setlist and some don't. */
export function setlistToggle(
  { known, concerts }: { known: number; concerts: number },
  t: SetlistText,
) {
  return {
    offered: known > 0 && known < concerts,
    param: SETLIST_PARAM,
    value: EVERY_SETLIST,
    label: t("live.withUnknown"),
  };
}

/** The concerts a page's filters keep, both ends of the range included. Those with no known
 * setlist are left out when asked, unless none of the rest has one, so a list never empties. */
export function keptConcerts<Row extends ConcertSummary>(
  rows: Row[],
  range: DateRange,
  { cityId, known = false }: { cityId?: number; known?: boolean } = {},
): Row[] {
  const kept = rows.filter(
    (concert) =>
      withinRange(concert.date, range) && (cityId === undefined || concert.cityId === cityId),
  );
  const withSetlist = kept.filter((concert) => concert.songs > 0);
  return known && withSetlist.length > 0 ? withSetlist : kept;
}
