import { getTranslations } from "next-intl/server";
import type { ToggleChoice } from "@/live/address.helpers";
import { AddressPickers } from "@/live/address-picker";
import { concertPickersView } from "@/live/concert-filters.helpers";
import type { PickerChoice } from "@/live/use-address-picker";
import { isSignedIn } from "@/marks/went";

/** A concert list's pickers and filters, with one keeping to the concerts a signed-in visitor
 * went to. Rendered per request, inside the table, as only the visitor's session tells. */
export async function ConcertPickers({
  pickers = [],
  toggle = null,
}: {
  pickers?: PickerChoice[];
  toggle?: ToggleChoice | null;
}) {
  const [t, signedIn] = await Promise.all([getTranslations(), isSignedIn()]);
  return <AddressPickers pickers={pickers} toggles={concertPickersView(toggle, signedIn, t)} />;
}
