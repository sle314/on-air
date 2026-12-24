import type { Translate } from "@/i18n/index";
import type { ShowSummary } from "@/show/queries";

export const showProgress = (
  show: Pick<ShowSummary, "analysed" | "listed">,
  t: Translate<"show.progress">,
) => t("show.progress", { analysed: show.analysed, listed: show.listed });
