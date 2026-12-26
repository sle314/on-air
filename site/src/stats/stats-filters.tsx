import type { ReactNode } from "react";
import { CountryFields } from "@/countries/country-filter";
import type { CountryFilter } from "@/countries/filter";
import type { Country, CountryText } from "@/countries/names";
import { ChoiceList } from "@/shared/choice-list";
import { Dropdown } from "@/shared/dropdown";
import type { ScopeEpisode } from "@/stats/queries";
import {
  countryPickerView,
  episodePickerView,
  genrePickerView,
} from "@/stats/stats-filters.helpers";
import {
  ClearFilterLink,
  DateFieldInput,
  EpisodeCheckbox,
  EpisodeDay,
  EpisodeLabel,
  EpisodeList,
  EpisodeTitle,
  FilterFieldBox,
  FilterFieldHead,
  FilterFieldLabel,
  FilterFieldName,
  FilterSelectArrow,
  FilterSelectBox,
  FilterSelectField,
  SearchFilterField,
  YearField,
} from "@/stats/stats-filters.style";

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
    <FilterFieldBox>
      <FilterFieldHead>
        {id ? (
          <FilterFieldLabel htmlFor={id}>{label}</FilterFieldLabel>
        ) : (
          <FilterFieldName>{label}</FilterFieldName>
        )}
        {clear && <ClearFilterLink href={clear.href} label={clear.label} />}
      </FilterFieldHead>
      {children}
    </FilterFieldBox>
  );
}

/** A choice among a few, its arrow drawn like the dropdowns' beside it: with `allText`, a first
 * choice of none; otherwise one must be picked, `placeholder` showing until then. */
export function FilterSelect({
  id,
  name,
  picked,
  options,
  allText,
  placeholder,
}: {
  id: string;
  name: string;
  picked: string | null;
  options: { value: string; text: string }[];
  allText?: string;
  placeholder?: string;
}) {
  return (
    <FilterSelectBox>
      {/* Keyed by the choice, so Back to another one resets what it says. */}
      <FilterSelectField
        key={picked}
        id={id}
        name={name}
        required={allText === undefined}
        defaultValue={picked ?? ""}
      >
        {allText !== undefined ? (
          <option value="">{allText}</option>
        ) : (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.text}
          </option>
        ))}
      </FilterSelectField>
      <FilterSelectArrow />
    </FilterSelectBox>
  );
}

/** The show to count. */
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
    <FilterSelect
      id="stats-show"
      name="show"
      picked={picked}
      options={shows.map((show) => ({ value: show.slug, text: show.name }))}
      placeholder={placeholder}
    />
  );
}

/** A day, applied once whole; keyed by it, so Back resets what it shows. */
export function DateInput({ id, name, value }: { id: string; name: string; value: string | null }) {
  return <DateFieldInput key={value} id={id} name={name} defaultValue={value ?? ""} />;
}

/** Words to find in the songs' titles, artists, labels and genres, applied as they're typed;
 * not keyed by its value, which would reset it mid-word when the last pause's results land. */
export function SearchInput({ value, placeholder }: { value: string | null; placeholder: string }) {
  return (
    <SearchFilterField id="stats-search" defaultValue={value ?? ""} placeholder={placeholder} />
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
    <YearField
      key={value}
      name={name}
      defaultValue={value ?? ""}
      placeholder={placeholder}
      label={label}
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
  const view = genrePickerView(options, picked);
  if (view.hidden) return null;
  return (
    <FilterField label={label} clear={view.cleared ? clear : undefined}>
      <Dropdown summary={summary}>
        <ChoiceList name="genre" options={view.offered} picked={picked} search={search} />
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
  const view = countryPickerView(filter, t);
  return (
    <Dropdown summary={view.summary}>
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
  const view = episodePickerView(picked, episodes);
  return (
    <Dropdown summary={summary} align="end">
      <EpisodeList>
        {view.episodes.map((episode) => (
          <li key={episode.id}>
            <EpisodeLabel>
              <EpisodeCheckbox
                key={episode.tickedKey}
                name="e"
                value={episode.id}
                defaultChecked={episode.ticked}
              />
              <EpisodeDay>{episode.day}</EpisodeDay>
              <EpisodeTitle>{episode.title}</EpisodeTitle>
            </EpisodeLabel>
          </li>
        ))}
      </EpisodeList>
    </Dropdown>
  );
}
