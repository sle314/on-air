"use client";

import {
  TourLabel,
  TourLine,
  TourSelectArrow,
  TourSelectBox,
  TourSelectField,
} from "@/live/tour-picker.style";
import { useTourPicker } from "@/live/use-tour-picker";

/** Keeps a band's tab to one of its tours, by the address. */
export function TourPicker({
  label,
  allText,
  options,
}: {
  label: string;
  allText: string;
  options: { value: string; text: string }[];
}) {
  const { picked, pick } = useTourPicker();
  return (
    <TourLine>
      <TourLabel htmlFor="band-tour">{label}</TourLabel>
      <TourSelectBox>
        <TourSelectField id="band-tour" value={picked} onChange={pick}>
          <option value="">{allText}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.text}
            </option>
          ))}
        </TourSelectField>
        <TourSelectArrow />
      </TourSelectBox>
    </TourLine>
  );
}
