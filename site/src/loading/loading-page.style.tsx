import type { ReactNode } from "react";

const LAYOUTS = {
  table: "space-y-4",
  home: "space-y-6",
  search: "space-y-8",
  detail: "space-y-10",
} as const;

export type LoadingPageLayout = keyof typeof LAYOUTS;

export function LoadingPageBox({
  layout,
  children,
}: {
  layout?: LoadingPageLayout;
  children: ReactNode;
}) {
  return <div className={layout && LAYOUTS[layout]}>{children}</div>;
}

export function LoadingStatus({ children }: { children: ReactNode }) {
  return <output className="sr-only">{children}</output>;
}
