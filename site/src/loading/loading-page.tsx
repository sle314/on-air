import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  LoadingPageBox,
  type LoadingPageLayout,
  LoadingStatus,
} from "@/loading/loading-page.style";

/** A page's loading placeholder: its skeletons, and one status saying it is loading. */
export function LoadingPage({
  children,
  layout,
}: {
  children: ReactNode;
  layout?: LoadingPageLayout;
}) {
  const t = useTranslations("status");
  return (
    <LoadingPageBox layout={layout}>
      <LoadingStatus>{t("loading")}</LoadingStatus>
      {children}
    </LoadingPageBox>
  );
}
