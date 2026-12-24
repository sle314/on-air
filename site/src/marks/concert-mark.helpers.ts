import type { Translate } from "@/i18n/index";

export interface ConcertMarkLabels {
  mark: string;
  signIn: string;
  failed: string;
}

export function concertMarkLabels(
  t: Translate<"marks.mark" | "marks.signIn" | "marks.failed">,
): ConcertMarkLabels {
  return { mark: t("marks.mark"), signIn: t("marks.signIn"), failed: t("marks.failed") };
}
