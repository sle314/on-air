"use client";

import type { ReactNode } from "react";
import type { ToggleChoice } from "@/live/address.helpers";
import {
  PickerArea,
  PickerBar,
  PickerControls,
  PickerLabel,
  PickerLine,
  PickerResults,
  PickerSelectArrow,
  PickerSelectBox,
  PickerSelectField,
  PickerToggleLink,
} from "@/live/address-picker.style";
import { type PickerChoice, useAddressFilters } from "@/live/use-address-picker";

/** Keeps a page to its choices, such as a tour and a town, and to a filter a link turns on and
 * off, by address parameters; the results it is given are marked busy while a choice loads. */
export function AddressFilters({
  pickers,
  toggle = null,
  children,
}: {
  pickers: PickerChoice[];
  toggle?: ToggleChoice | null;
  children?: ReactNode;
}) {
  const { pending, hasControls, hasPickers, choices, pick, link } = useAddressFilters(
    pickers,
    toggle,
  );
  return (
    <PickerArea>
      {hasControls && (
        <PickerControls>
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
          {link && (
            <PickerLine>
              <PickerToggleLink href={link.href} onClick={link.follow}>
                {link.text}
              </PickerToggleLink>
            </PickerLine>
          )}
        </PickerControls>
      )}
      {children !== undefined && <PickerResults busy={pending}>{children}</PickerResults>}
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
