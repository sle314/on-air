import { getTranslations } from "next-intl/server";
import type { ToggleChoice } from "@/live/address.helpers";
import { AddressPickers } from "@/live/address-picker";
import { concertPickersView } from "@/live/concert-pickers.helpers";
import type { PickerChoice } from "@/live/use-address-picker";
import { RefreshOnSaves } from "@/marks/refresh-on-saves";
import { isSignedIn } from "@/marks/went";
import type { SearchParams } from "@/shared/urls";

const NO_FOCUS: readonly string[] = [];

/** A concert list's pickers and filters, with one keeping to the concerts a signed-in visitor
 * went to, unless it lists only those. Rendered per request, inside the table, as only the
 * visitor's session tells. */
export async function ConcertPickers({
  searchParams,
  pickers = [],
  toggle = null,
  ownOnly = false,
}: {
  searchParams: Promise<SearchParams>;
  pickers?: PickerChoice[];
  toggle?: ToggleChoice | null;
  ownOnly?: boolean;
}) {
  const [raw, t, signedIn] = await Promise.all([searchParams, getTranslations(), isSignedIn()]);
  const view = concertPickersView(toggle, signedIn, raw, t, ownOnly);
  return (
    <>
      {view.followsMarks && <RefreshOnSaves of="marks" focusIds={NO_FOCUS} />}
      <AddressPickers pickers={pickers} toggles={view.toggles} />
    </>
  );
}
