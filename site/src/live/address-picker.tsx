"use client";

import type { ReactNode } from "react";
import {
  PickerLabel,
  PickerLine,
  PickerResults,
  PickerSelectArrow,
  PickerSelectBox,
  PickerSelectField,
} from "@/live/address-picker.style";
import { useAddressPicker } from "@/live/use-address-picker";

/** Keeps a page to one of its choices, such as a tour or a band, by an address parameter. */
export function AddressPicker({
  param,
  label,
  allText,
  picked,
  options,
  children,
}: {
  param: string;
  label: string;
  allText?: string;
  /** The choice the server settled on, which may differ from the address after a fallback. */
  picked?: string;
  options: { value: string; text: string }[];
  children?: ReactNode;
}) {
  const { id, shown, pending, pick } = useAddressPicker(param, picked);
  return (
    <>
      <PickerLine>
        <PickerLabel htmlFor={id}>{label}</PickerLabel>
        <PickerSelectBox>
          <PickerSelectField id={id} value={shown} onChange={pick}>
            {allText !== undefined && <option value="">{allText}</option>}
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.text}
              </option>
            ))}
          </PickerSelectField>
          <PickerSelectArrow />
        </PickerSelectBox>
      </PickerLine>
      {children !== undefined && <PickerResults busy={pending}>{children}</PickerResults>}
    </>
  );
}
