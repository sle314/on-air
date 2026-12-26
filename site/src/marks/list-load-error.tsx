"use client";

import { useTranslations } from "next-intl";
import { ListLoadErrorText } from "@/marks/list-load-error.style";
import { useListLoadError } from "@/marks/use-list-load-error";
import type { VisitorList } from "@/marks/visitor-stores";

/** Above a list: why none of its rows shows a mark or star, when the visitor's didn't come. */
export function ListLoadError({ of }: { of: VisitorList }) {
  const t = useTranslations();
  const { failed, message } = useListLoadError(of);
  return failed ? <ListLoadErrorText>{t(message)}</ListLoadErrorText> : null;
}
