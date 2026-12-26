"use client";

import { Combobox } from "@base-ui/react/combobox";
import {
  BandPickerEmpty,
  BandPickerField,
  BandPickerInput,
  BandPickerInputGroup,
  BandPickerItem,
  BandPickerList,
  BandPickerPopup,
  BandPickerTrigger,
} from "@/live/band-picker.style";
import type { BandChoice } from "@/live/live-stats-page.helpers";
import { useBandPicker } from "@/live/use-band-picker";

/** A band field that narrows the bands as it is typed in and opens the one picked. */
export function BandPicker({
  id,
  bands,
  picked,
  text,
}: {
  id: string;
  bands: BandChoice[];
  picked: BandChoice | null;
  text: { placeholder: string; open: string; none: string };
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
        <BandPickerInputGroup>
          <BandPickerInput id={id} placeholder={text.placeholder} />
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
