"use client";

import { useTranslations } from "next-intl";
import { MarksLoadErrorText } from "@/marks/marks-load-error.style";
import { useMarksLoadError } from "@/marks/use-marks-load-error";

/** Above a list of concerts: why none shows a mark, when the visitor's marks didn't come. */
export function MarksLoadError() {
  const t = useTranslations("marks");
  const { failed } = useMarksLoadError();
  return failed ? <MarksLoadErrorText>{t("loadFailed")}</MarksLoadErrorText> : null;
}
