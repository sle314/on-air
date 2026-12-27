"use client";

import { ShowPickerArrow, ShowPickerBox, ShowPickerField } from "@/stats/show-picker.style";
import { useShowPicker } from "@/stats/use-show-picker";

/** A show field that opens the stats of the show picked. */
export function ShowPicker({
  id,
  shows,
  placeholder,
}: {
  id: string;
  shows: { slug: string; name: string }[];
  placeholder: string;
}) {
  const { pending, choose } = useShowPicker();
  return (
    <ShowPickerBox>
      <ShowPickerField id={id} busy={pending} onChange={choose}>
        <option value="" disabled>
          {placeholder}
        </option>
        {shows.map((show) => (
          <option key={show.slug} value={show.slug}>
            {show.name}
          </option>
        ))}
      </ShowPickerField>
      <ShowPickerArrow />
    </ShowPickerBox>
  );
}
