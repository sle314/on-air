import type { ToggleChoice } from "@/live/address.helpers";
import { WENT_PARAM, type WentText, wentOnly, wentToggle } from "@/live/concert-filters.helpers";
import type { SearchParams } from "@/shared/urls";
import { carriedOf } from "@/show/show-table.helpers";

/** A concert list's filter links, the page's own then the went-to one when signed in; and
 * whether the list is kept to the visitor's marks, so it redraws as they change. */
export function concertPickersView(
  toggle: ToggleChoice | null,
  signedIn: boolean,
  raw: SearchParams,
  t: WentText,
) {
  return {
    toggles: [toggle, wentToggle(signedIn, t)].filter((choice) => choice !== null),
    followsMarks: signedIn && wentOnly(carriedOf(raw, [WENT_PARAM])),
  };
}
