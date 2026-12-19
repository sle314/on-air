import type { Translate } from "@/i18n/index";

/** The status text: empty while idle, so the region is in place before anything is announced. */
export const spinnerView = (
  { active, label }: { active: boolean; label?: string },
  t: Translate<"loading">,
) => ({ text: active ? (label ?? t("loading")) : "" });
