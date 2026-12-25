import { countryFieldsView, countryFilterFormView } from "@/countries/country-filter.helpers";
import {
  CountryFieldsBox,
  CountryFilterRow,
  CountryForm,
  ModeFieldset,
  ModeLabel,
  ModeLegend,
  ModeRadio,
  PickLegend,
} from "@/countries/country-filter.style";
import type { CountryFilter } from "@/countries/filter";
import type { Country, CountryText } from "@/countries/names";
import { ChoiceList } from "@/shared/choice-list";
import { ClearLink } from "@/shared/clear-link";
import { Dropdown } from "@/shared/dropdown";
import { Button } from "@/shared/ui/button";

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

/** A form in a dropdown that filters a table by country, keeping the given fields. */
export function CountryFilterForm({
  action,
  keep,
  offered,
  filter,
  t,
}: {
  action: string;
  /** Other state the table keeps when the filter changes, e.g. its sort. */
  keep: Record<string, string>;
  offered: Country[];
  filter: CountryFilter;
  t: CountryText;
}) {
  const view = countryFilterFormView(action, keep, filter, t);
  return (
    <CountryFilterRow>
      <Dropdown summary={view.summary}>
        <CountryForm action={action}>
          {view.kept.map((field) => (
            <input key={field.name} type="hidden" name={field.name} value={field.value} />
          ))}
          <CountryFields offered={offered} filter={filter} t={t} />
          <Button type="submit" size="sm">
            {t("apply")}
          </Button>
        </CountryForm>
      </Dropdown>
      {view.clearHref && <ClearLink href={view.clearHref}>{t("clear")}</ClearLink>}
    </CountryFilterRow>
  );
}
