"use client";

import type { Choice } from "@/shared/choice-list.helpers";
import {
  ChoiceCheckbox,
  ChoiceGrid,
  ChoiceLabel,
  ChoiceListBox,
  ChoiceName,
  ChoiceSearch,
} from "@/shared/choice-list.style";
import { useChoiceList } from "@/shared/use-choice-list";

/** Checkboxes submitting the ticked choices as `name`, repeated, for a GET form. Those a search
 * hides stay in the form, so narrowing the list never unticks anything. */
export function ChoiceList({
  name,
  options,
  picked,
  search,
}: {
  name: string;
  options: Choice[];
  /** The ticked values. */
  picked: readonly string[];
  /** The search box's placeholder, also its accessible name; without it, no search box. */
  search?: string;
}) {
  const { text, searchable, rows, changeText, keepEnter } = useChoiceList(options, picked, search);
  return (
    <ChoiceListBox>
      {searchable && (
        <ChoiceSearch
          type="search"
          value={text}
          onChange={changeText}
          onKeyDown={keepEnter}
          placeholder={search}
          aria-label={search}
        />
      )}
      <ChoiceGrid>
        {rows.map((row) => (
          <li key={row.value} hidden={row.hidden}>
            <ChoiceLabel title={row.label}>
              <ChoiceCheckbox
                key={row.checkboxKey}
                name={name}
                value={row.value}
                defaultChecked={row.ticked}
              />
              <ChoiceName>{row.label}</ChoiceName>
            </ChoiceLabel>
          </li>
        ))}
      </ChoiceGrid>
    </ChoiceListBox>
  );
}
