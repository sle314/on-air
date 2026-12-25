import type { Translate } from "@/i18n/index";
import type { ToggleChoice } from "@/live/address.helpers";
import type { ConcertSummary } from "@/live/queries";
import type { DateRange } from "@/shared/date-range";
import type { Carried } from "@/show/show-table.helpers";

/** The address parameter keeping concerts to those with a known setlist. */
export const SETLIST_PARAM = "setlist";
export const KNOWN_SETLIST = "known";

export type SetlistText = Translate<"live.knownOnly" | "live.everyConcert">;

/** The address parameter keeping concerts to those the signed-in visitor went to. */
export const WENT_PARAM = "went";
const WENT = "1";

export type WentText = Translate<"live.wentOnly" | "live.wentToo">;

/** Whether the address asks for only the concerts the visitor went to. */
export const wentOnly = (carried: Carried) => carried[WENT_PARAM] === WENT;

/** A link turning the went-to filter on and off, for a signed-in visitor only. */
export function wentToggle(signedIn: boolean, t: WentText): ToggleChoice | null {
  return signedIn
    ? {
        offered: true,
        param: WENT_PARAM,
        value: WENT,
        askText: t("live.wentOnly"),
        clearText: t("live.wentToo"),
      }
    : null;
}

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

/** A concert list's filter links: the page's own, then the went-to one when signed in. */
export function concertPickersView(
  toggle: ToggleChoice | null,
  signedIn: boolean,
  t: WentText,
): ToggleChoice[] {
  return [toggle, wentToggle(signedIn, t)].filter((choice) => choice !== null);
}
