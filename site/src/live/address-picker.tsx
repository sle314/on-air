"use client";

import {
  PickerLabel,
  PickerLine,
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
  options,
}: {
  param: string;
  label: string;
  allText: string;
  options: { value: string; text: string }[];
}) {
  const { id, picked, pick } = useAddressPicker(param);
  return (
    <PickerLine>
      <PickerLabel htmlFor={id}>{label}</PickerLabel>
      <PickerSelectBox>
        <PickerSelectField id={id} value={picked} onChange={pick}>
          <option value="">{allText}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.text}
            </option>
          ))}
        </PickerSelectField>
        <PickerSelectArrow />
      </PickerSelectBox>
    </PickerLine>
  );
}
