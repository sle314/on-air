import {
  countryFieldsView,
  countryFilterFormView,
  countryPickerView,
} from "@/countries/country-filter.helpers";
import {
  CountryFieldsBox,
  ModeFieldset,
  ModeLabel,
  ModeLegend,
  ModeRadio,
  PickLegend,
} from "@/countries/country-filter.style";
import type { CountryFilter } from "@/countries/filter";
import type { Country, CountryText } from "@/countries/names";
import { ChoiceList } from "@/shared/choice-list";
import { Dropdown } from "@/shared/dropdown";
import { FilterBar } from "@/shared/filter-bar";
import { FilterField } from "@/shared/filter-field";
import { FilterPanel } from "@/shared/filter-panel";

/** Checkboxes for the offered countries and the choice of keeping or leaving out the checked
 * ones, for a GET form: they submit as `country` repeated and `except=1`. */
export function CountryFields({
  offered,
  filter,
  t,
}: {
  offered: Country[];
  filter: CountryFilter;
  t: CountryText;
}) {
  const view = countryFieldsView(offered, filter);
  return (
    <CountryFieldsBox>
      <fieldset>
        <PickLegend>{t("pick")}</PickLegend>
        <ChoiceList name="country" options={view.options} picked={filter.countries} />
      </fieldset>
      <ModeFieldset>
        <ModeLegend>{t("mode")}</ModeLegend>
        <ModeLabel>
          <ModeRadio key={view.only.key} name="except" value="" defaultChecked={view.only.picked} />
          {t("onlyChoice")}
        </ModeLabel>
        <ModeLabel>
          <ModeRadio
            key={view.except.key}
            name="except"
            value="1"
            defaultChecked={view.except.picked}
          />
          {t("exceptChoice")}
        </ModeLabel>
      </ModeFieldset>
    </CountryFieldsBox>
  );
}

/** The countries in a filter panel of their own, applied as the dropdown closes, keeping the
 * given fields. */
export function CountryFilterForm({
  action,
  keep,
  offered,
  filter,
  t,
}: {
  action: string;
  /** Other state the page keeps when the filter changes, e.g. its sort. */
  keep: Record<string, string>;
  offered: Country[];
  filter: CountryFilter;
  t: CountryText;
}) {
  const view = countryFilterFormView(action, keep, filter, t);
  return (
    <FilterPanel>
      <FilterBar
        action={action}
        inline
        filters={
          <>
            {view.kept.map((field) => (
              <input key={field.name} type="hidden" name={field.name} value={field.value} />
            ))}
            <FilterField label={t("label")} clear={view.clear}>
              <CountryPicker filter={filter} offered={offered} t={t} />
            </FilterField>
          </>
        }
      />
    </FilterPanel>
  );
}

/** Country tick boxes in a dropdown, applied as it closes. */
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
