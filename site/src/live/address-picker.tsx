"use client";

import type { ReactNode } from "react";
import {
  PickerBar,
  PickerLabel,
  PickerLine,
  PickerResults,
  PickerSelectArrow,
  PickerSelectBox,
  PickerSelectField,
} from "@/live/address-picker.style";
import { type PickerChoice, useAddressFilters } from "@/live/use-address-picker";

/** Keeps a page to its choices, such as a tour and a town, by address parameters; the results
 * it is given are marked busy while a choice loads. */
export function AddressFilters({
  pickers,
  children,
}: {
  pickers: PickerChoice[];
  children?: ReactNode;
}) {
  const { pending, hasPickers, choices, pick } = useAddressFilters(pickers);
  return (
    <>
      {hasPickers && (
        <PickerBar>
          {choices.map((picker) => (
            <PickerLine key={picker.param}>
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
            </PickerLine>
          ))}
        </PickerBar>
      )}
      {children !== undefined && <PickerResults busy={pending}>{children}</PickerResults>}
    </>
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
