"use client";

import { useState } from "react";
import { Input } from "@/shared/ui/input";

/** Above this many choices, a box to narrow them by name. */
const SEARCH_FROM = 20;

export interface Choice {
  value: string;
  label: string;
}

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
  const [text, setText] = useState("");
  const ticked = new Set(picked);
  const wanted = text.trim().toLocaleLowerCase();
  return (
    <div className="space-y-3 text-sm">
      {search !== undefined && options.length > SEARCH_FROM && (
        <Input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          // Enter would submit the whole form; here it only narrows the list.
          onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
          placeholder={search}
          aria-label={search}
          className="h-8"
        />
      )}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-4 gap-y-1">
        {options.map((option) => (
          <li
            key={option.value}
            hidden={wanted !== "" && !option.label.toLocaleLowerCase().includes(wanted)}
          >
            <label className="flex items-center gap-2 whitespace-nowrap" title={option.label}>
              {/* Keyed by its tick, so one left over from before a link changed the filter goes. */}
              <input
                key={String(ticked.has(option.value))}
                type="checkbox"
                name={name}
                value={option.value}
                defaultChecked={ticked.has(option.value)}
                className="accent-primary"
              />
              <span className="truncate">{option.label}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
