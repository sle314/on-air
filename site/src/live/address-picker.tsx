"use client";

import type { ReactNode } from "react";
import type { ToggleChoice } from "@/live/address.helpers";
import {
  PickerArea,
  PickerField,
  PickerGroup,
  PickerLabel,
  PickerResults,
  PickerSelectArrow,
  PickerSelectBox,
  PickerSelectField,
  PickerToggleLink,
} from "@/live/address-picker.style";
import {
  type AddressFields,
  type PickerChoice,
  useAddressFilters,
} from "@/live/use-address-picker";
import { FilterPanel } from "@/shared/filter-panel";

/** Each choice as a select with its name above it, then the toggle's link. */
function PickerFields({ choices, pick, link }: AddressFields) {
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
      {link && (
        <PickerToggleLink href={link.href} onClick={link.follow}>
          {link.text}
        </PickerToggleLink>
      )}
    </>
  );
}

/** A page's choices, such as a tour and a town, and a filter a link turns on and off, kept in
 * address parameters, for a filter panel that holds more; marked pending while a choice loads,
 * so what follows the panel dims. */
export function AddressPickers({
  pickers,
  toggle = null,
}: {
  pickers: PickerChoice[];
  toggle?: ToggleChoice | null;
}) {
  const fields = useAddressFilters(pickers, toggle);
  return (
    <PickerGroup pending={fields.pending}>
      <PickerFields {...fields} />
    </PickerGroup>
  );
}

/** Keeps a page to its choices in a filter panel of their own; the results it is given are
 * marked busy while a choice loads. */
export function AddressFilters({
  pickers,
  toggle = null,
  children,
}: {
  pickers: PickerChoice[];
  toggle?: ToggleChoice | null;
  children?: ReactNode;
}) {
  const fields = useAddressFilters(pickers, toggle);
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
