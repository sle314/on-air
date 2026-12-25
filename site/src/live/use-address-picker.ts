import { type ChangeEvent, use } from "react";
import { shownChoice, type ToggleChoice, toggleBox } from "@/live/address.helpers";
import { AddressQueryContext, useAddressQuery } from "@/shared/use-address-scope";

export interface PickerChoice {
  param: string;
  label: string;
  allText?: string;
  /** The choice the server settled on, which may differ from the address after a fallback. */
  picked?: string;
  options: { value: string; text: string }[];
}

export interface AddressFields {
  boxes: NonNullable<ReturnType<typeof toggleBox>>[];
  pending: boolean;
  hasControls: boolean;
  choices: (PickerChoice & { id: string; shown: string })[];
  pick: (param: string, event: ChangeEvent<HTMLSelectElement>) => void;
}

/** Each picker with the choice it shows, which stays while the next page loads, as a
 * controlled select would otherwise undo it until the address changes; and the toggles' tick boxes. */
export function useAddressPickers(
  pickers: PickerChoice[],
  toggles: readonly ToggleChoice[] = [],
): AddressFields {
  const own = useAddressQuery();
  const { query, loaded, pending, go } = use(AddressQueryContext) ?? own;
  const asked = new URLSearchParams(query);
  const boxes = toggles.map((toggle) => toggleBox(toggle, asked, go)).filter((box) => box !== null);
  return {
    boxes,
    pending,
    hasControls: pickers.length > 0 || boxes.length > 0,
    choices: pickers.map((picker) => ({
      ...picker,
      id: `pick-${picker.param}`,
      shown: shownChoice(picker, asked, loaded),
    })),
    pick: (param: string, event: ChangeEvent<HTMLSelectElement>) => go(param, event.target.value),
  };
}

/** The pickers of a page that has no table to share their query with. */
export const useAddressFilters = (pickers: PickerChoice[]) => useAddressPickers(pickers);
