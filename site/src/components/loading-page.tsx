import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

/** A page's loading placeholder: its skeletons, and one status saying it is loading. */
export function LoadingPage({ children, className }: { children: ReactNode; className?: string }) {
  const t = useTranslations("status");
  return (
    <div className={className}>
      <output className="sr-only">{t("loading")}</output>
      {children}
    </div>
  );
}
