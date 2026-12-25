"use client";

import type { ReactNode } from "react";
import type { ToggleChoice } from "@/live/address.helpers";
import {
  PickerArea,
  PickerField,
  PickerLabel,
  PickerResults,
  PickerSelectArrow,
  PickerSelectBox,
  PickerSelectField,
  PickerToggleBox,
  PickerToggleLabel,
} from "@/live/address-picker.style";
import {
  type AddressFields,
  type PickerChoice,
  useAddressFilters,
  useAddressPickers,
} from "@/live/use-address-picker";
import { FilterPanel } from "@/shared/filter-panel";

/** Each choice as a select with its name above it, then the toggles' tick boxes. */
function PickerFields({ choices, pick, boxes }: AddressFields) {
  return (
    <>
      {choices.map((picker) => (
        <PickerField key={picker.param}>
          <PickerLabel htmlFor={picker.id}>{picker.label}</PickerLabel>
          <PickerSelectBox>
            <PickerSelectField
              id={picker.id}
              value={picker.shown}
              onChange={(event) => pick(picker.param, event)}
            >
              {picker.allText !== undefined && <option value="">{picker.allText}</option>}
              {picker.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.text}
                </option>
              ))}
            </PickerSelectField>
            <PickerSelectArrow />
          </PickerSelectBox>
        </PickerField>
      ))}
      {boxes.map((box) => (
        <PickerToggleLabel key={box.id}>
          <PickerToggleBox id={box.id} checked={box.checked} onChange={box.flip} />
          {box.label}
        </PickerToggleLabel>
      ))}
    </>
  );
}

/** A page's choices, such as a tour and a town, and filters tick boxes turn on and off, kept in
 * address parameters, for a filter panel that holds more; inside an `AddressScope`, the table
 * they filter is busy while a choice loads. */
export function AddressPickers({
  pickers,
  toggles = [],
}: {
  pickers: PickerChoice[];
  toggles?: readonly ToggleChoice[];
}) {
  const fields = useAddressPickers(pickers, toggles);
  return fields.hasControls && <PickerFields {...fields} />;
}

/** Keeps a page to its choices in a filter panel of their own; the results it is given are
 * marked busy while a choice loads. */
export function AddressFilters({
  pickers,
  children,
}: {
  pickers: PickerChoice[];
  children?: ReactNode;
}) {
  const fields = useAddressFilters(pickers);
  return (
    <PickerArea>
      {fields.hasControls && (
        <FilterPanel>
          <PickerFields {...fields} />
        </FilterPanel>
      )}
      {children !== undefined && <PickerResults busy={fields.pending}>{children}</PickerResults>}
    </PickerArea>
  );
}

/** Keeps a page to one of its choices, such as a tour or a band, by an address parameter. */
export function AddressPicker({
  children,
  ...picker
}: PickerChoice & {
  children?: ReactNode;
}) {
  return <AddressFilters pickers={[picker]}>{children}</AddressFilters>;
}
