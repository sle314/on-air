import { getTranslations } from "next-intl/server";
import { APPLIED_LIST_ID, type AppliedFilter } from "@/stats/applied-filters.helpers";
import { AppliedBar, AppliedList, FilterChip, ShowChip } from "@/stats/applied-filters.style";
import { ClearAll, RemoveFilter } from "@/stats/filter-links";

/** The show, when named, and each filter in use, as chips that remove themselves, above the
 * results. */
export async function AppliedFilters({
  show,
  filters,
  clearAllHref,
}: {
  /** The show or band counted, when the page doesn't name it already. */
  show?: string;
  filters: AppliedFilter[];
  clearAllHref: string | null;
}) {
  const t = await getTranslations("stats.applied");
  return (
    <AppliedBar>
      <AppliedList id={APPLIED_LIST_ID} label={t("label")}>
        {show && <ShowChip>{show}</ShowChip>}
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
