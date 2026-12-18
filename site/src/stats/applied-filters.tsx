import { getTranslations } from "next-intl/server";
import type { AppliedFilter } from "@/stats/applied-filters.helpers";
import {
  AppliedBar,
  AppliedList,
  ClearAllLink,
  FilterChip,
  RemoveFilterLink,
  ShowChip,
} from "@/stats/applied-filters.style";

/** The show and each filter in use, as chips that remove themselves, above the results. */
export async function AppliedFilters({
  show,
  filters,
  clearAllHref,
}: {
  show: string;
  filters: AppliedFilter[];
  clearAllHref: string | null;
}) {
  const t = await getTranslations("stats.applied");
  return (
    <AppliedBar>
      <AppliedList label={t("label")}>
        <ShowChip>{show}</ShowChip>
        {filters.map((filter) => (
          <FilterChip key={filter.key}>
            {filter.text}
            <RemoveFilterLink href={filter.removeHref} label={filter.removeLabel} />
          </FilterChip>
        ))}
      </AppliedList>
      {clearAllHref && <ClearAllLink href={clearAllHref}>{t("clearAll")}</ClearAllLink>}
    </AppliedBar>
  );
}
