import type { Translate } from "@/i18n/index";
import { dateRangeFormView } from "@/list/date-range-form.helpers";
import { RangeForm, RangeInput, RangeLabel, RangeRow } from "@/list/date-range-form.style";
import { ClearLink } from "@/shared/clear-link";
import { Button } from "@/shared/ui/button";

/** Air dates to count a table's rows over, for a GET form that keeps the table's other state. */
export type DateRangeText = Translate<"from" | "to" | "applyDates" | "allDates">;

export function DateRangeForm({
  action,
  keep,
  from,
  to,
  clearHref,
  t,
}: {
  action: string;
  keep: { name: string; value: string }[];
  from: string | null;
  to: string | null;
  clearHref: string | null;
  t: DateRangeText;
}) {
  const view = dateRangeFormView(keep, { from, to });
  return (
    <RangeRow>
      <RangeForm action={action}>
        {view.kept.map((field) => (
          <input key={field.key} type="hidden" name={field.name} value={field.value} />
        ))}
        <RangeLabel htmlFor="table-from">
          {t("from")}
          <RangeInput
            key={view.from.key}
            id="table-from"
            name="from"
            defaultValue={view.from.value}
          />
        </RangeLabel>
        <RangeLabel htmlFor="table-to">
          {t("to")}
          <RangeInput key={view.to.key} id="table-to" name="to" defaultValue={view.to.value} />
        </RangeLabel>
        <Button type="submit" size="sm">
          {t("applyDates")}
        </Button>
      </RangeForm>
      {clearHref && <ClearLink href={clearHref}>{t("allDates")}</ClearLink>}
    </RangeRow>
  );
}
