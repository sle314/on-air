import type { ReactNode } from "react";

export function PhotoFigure({ children }: { children: ReactNode }) {
  return <figure className="w-40 shrink-0 space-y-1">{children}</figure>;
}

export function PhotoCaption({ children }: { children: ReactNode }) {
  return <figcaption className="text-xs text-muted-foreground">{children}</figcaption>;
}
