"use client";

import { Combobox } from "@base-ui/react/combobox";
import {
  BandPickerEmpty,
  BandPickerField,
  BandPickerInput,
  BandPickerInputGroup,
  BandPickerItem,
  BandPickerLabel,
  BandPickerList,
  BandPickerPopup,
  BandPickerTrigger,
} from "@/live/band-picker.style";
import type { BandChoice } from "@/live/live-stats-page.helpers";
import { useBandPicker } from "@/live/use-band-picker";

const INPUT_ID = "live-stats-band";

/** A band field that narrows the bands as it is typed in and opens the one picked. */
export function BandPicker({
  bands,
  picked,
  text,
}: {
  bands: BandChoice[];
  picked: BandChoice | null;
  text: { label: string; placeholder: string; open: string; none: string };
}) {
  const { pending, choose, label, same } = useBandPicker();
  return (
    <Combobox.Root
      items={bands}
      value={picked}
      onValueChange={choose}
      itemToStringLabel={label}
      isItemEqualToValue={same}
    >
      <BandPickerField busy={pending}>
        <BandPickerLabel htmlFor={INPUT_ID}>{text.label}</BandPickerLabel>
        <BandPickerInputGroup>
          <BandPickerInput id={INPUT_ID} placeholder={text.placeholder} />
          <BandPickerTrigger label={text.open} />
        </BandPickerInputGroup>
      </BandPickerField>
      <BandPickerPopup>
        <BandPickerEmpty>{text.none}</BandPickerEmpty>
        <BandPickerList>
          {(band: BandChoice) => (
            <BandPickerItem key={band.slug} value={band}>
              {band.name}
            </BandPickerItem>
          )}
        </BandPickerList>
      </BandPickerPopup>
    </Combobox.Root>
  );
}
