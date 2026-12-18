import type { ReactNode } from "react";

export function SearchPageStack({ children }: { children: ReactNode }) {
  return <div className="space-y-8">{children}</div>;
}

export function ShownNote({ children }: { children: string }) {
  return <p className="mb-2 text-sm text-muted-foreground">{children}</p>;
}
