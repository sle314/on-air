import { getTranslations } from "next-intl/server";
import { APPLIED_LIST_ID, type AppliedFilter } from "@/stats/applied-filters.helpers";
import { AppliedBar, AppliedList, FilterChip } from "@/stats/applied-filters.style";
import { ClearAll, RemoveFilter } from "@/stats/filter-links";

/** Each filter in use, as chips that remove themselves, above the results. Drawn with none
 * too, as removing the last moves focus to the list. */
export async function AppliedFilters({
  filters,
  clearAllHref,
}: {
  filters: AppliedFilter[];
  clearAllHref: string | null;
}) {
  const t = await getTranslations("stats.applied");
  return (
    <AppliedBar>
      <AppliedList id={APPLIED_LIST_ID} label={t("label")}>
        {filters.map((filter) => (
          <FilterChip key={filter.key}>
            {filter.text}
            <RemoveFilter href={filter.removeHref} label={filter.removeLabel} />
          </FilterChip>
        ))}
      </AppliedList>
      {clearAllHref && <ClearAll href={clearAllHref}>{t("clearAll")}</ClearAll>}
    </AppliedBar>
  );
}
