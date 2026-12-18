import { ChevronDown, X } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { CountryFields } from "@/countries/country-filter";
import type { CountryFilter } from "@/countries/filter";
import { type Country, type CountryText, countrySummary } from "@/countries/names";
import { airDate } from "@/i18n/format";
import { ChoiceList } from "@/shared/choice-list";
import { Dropdown } from "@/shared/dropdown";
import { Input } from "@/shared/ui/input";
import type { ScopeEpisode } from "@/stats/queries";

/** A filter with its name above it, and beside the name a way to drop it once it is set;
 * without `id` the name is plain text, for a dropdown that names what it holds on its own
 * button. */
export function FilterField({
  id,
  label,
  clear,
  children,
}: {
  id?: string;
  label: string;
  /** The page without this filter, and what dropping it is called; left out while unset. */
  clear?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      <span className="flex items-center justify-between gap-2">
        {id ? (
          <label htmlFor={id} className="text-muted-foreground">
            {label}
          </label>
        ) : (
          <span className="text-muted-foreground">{label}</span>
        )}
        {/* The ::after box widens the 18px button to a 24px target without taking room. */}
        {clear && (
          <Link
            href={clear.href}
            scroll={false}
            aria-label={clear.label}
            title={clear.label}
            className="relative -my-1 rounded-sm p-0.5 text-muted-foreground after:absolute after:-inset-[3px] hover:bg-muted hover:text-foreground"
          >
            <X aria-hidden className="size-3.5" />
          </Link>
        )}
      </span>
      {children}
    </div>
  );
}

/** The show to count, its arrow drawn like the dropdowns' beside it. */
export function ShowSelect({
  shows,
  picked,
  placeholder,
}: {
  shows: { id: number; slug: string; name: string }[];
  picked: string | null;
  placeholder: string;
}) {
  return (
    <div className="relative w-fit max-w-full">
      {/* Keyed by the show, so Back to another show resets what it says. */}
      <select
        key={picked}
        id="stats-show"
        name="show"
        required
        defaultValue={picked ?? ""}
        className="h-8 max-w-72 appearance-none truncate rounded-lg border border-input bg-transparent pr-8 pl-2.5 text-sm"
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {shows.map((known) => (
          <option key={known.id} value={known.slug}>
            {known.name}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  );
}

/** A year typed in full, applied once it has four digits or is emptied. */
export function YearInput({
  name,
  value,
  placeholder,
  label,
}: {
  name: string;
  value: number | null;
  placeholder: string;
  label: string;
}) {
  return (
    <Input
      key={value}
      type="number"
      name={name}
      inputMode="numeric"
      min={1000}
      max={9999}
      defaultValue={value ?? ""}
      placeholder={placeholder}
      aria-label={label}
      className="w-20"
    />
  );
}

/** Genre tick boxes in a dropdown, applied as it closes. */
export function GenrePicker({
  label,
  options,
  picked,
  summary,
  search,
  clear,
}: {
  label: string;
  options: string[];
  picked: string[];
  summary: string;
  search: string;
  clear: { href: string; label: string };
}) {
  if (options.length === 0 && picked.length === 0) return null;
  // Ticked ones first, so they can be seen and unticked without searching a long list.
  const offered = [...picked, ...options.filter((option) => !picked.includes(option))];
  return (
    <FilterField label={label} clear={picked.length > 0 ? clear : undefined}>
      <Dropdown summary={summary}>
        <ChoiceList
          name="genre"
          options={offered.map((genre) => ({ value: genre, label: genre }))}
          picked={picked}
          search={search}
        />
      </Dropdown>
    </FilterField>
  );
}

export function CountryPicker({
  filter,
  offered,
  t,
}: {
  filter: CountryFilter;
  offered: Country[];
  t: CountryText;
}) {
  return (
    <Dropdown summary={countrySummary(filter, t)}>
      <CountryFields offered={offered} filter={filter} t={t} />
    </Dropdown>
  );
}

/** Checkboxes for picking episodes in the range, inside the filters' form. */
export function EpisodePicker({
  picked,
  episodes,
  summary,
}: {
  /** The picked episode ids, or null when the whole range counts. */
  picked: number[] | null;
  episodes: ScopeEpisode[];
  summary: string;
}) {
  const ticked = new Set(picked);
  return (
    <Dropdown summary={summary} align="end">
      <ul className="space-y-1">
        {episodes.map((episode) => (
          <li key={episode.id}>
            <label className="flex items-baseline gap-2 text-sm">
              <input
                key={String(ticked.has(episode.id))}
                type="checkbox"
                name="e"
                value={episode.id}
                defaultChecked={ticked.has(episode.id)}
                className="accent-primary"
              />
              <span className="shrink-0 tabular-nums">{airDate(episode.airDate)}</span>
              <span className="truncate text-muted-foreground">{episode.title}</span>
            </label>
          </li>
        ))}
      </ul>
    </Dropdown>
  );
}
