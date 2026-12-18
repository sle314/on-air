import { getTranslations } from "next-intl/server";
import type { AppliedFilter } from "@/stats/applied-filters.helpers";
import {
  AppliedList,
  ClearAllItem,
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
    <AppliedList label={t("label")}>
      <ShowChip>{show}</ShowChip>
      {filters.map((filter) => (
        <FilterChip key={filter.key}>
          {filter.text}
          <RemoveFilterLink href={filter.removeHref} label={filter.removeLabel} />
        </FilterChip>
      ))}
      {clearAllHref && <ClearAllItem href={clearAllHref}>{t("clearAll")}</ClearAllItem>}
    </AppliedList>
  );
}
