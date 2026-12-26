import type { ReactNode } from "react";

export function SearchPageStack({ children }: { children: ReactNode }) {
  return <div className="space-y-8">{children}</div>;
}

export function ShownNote({ children }: { children: string }) {
  return <p className="mb-2 text-sm text-muted-foreground">{children}</p>;
}

export function SearchGroup({ children }: { children: ReactNode }) {
  return <div className="space-y-4">{children}</div>;
}

export function SearchGroupTitle({ children }: { children: string }) {
  return <h2 className="border-b pb-2 font-heading text-xl font-semibold">{children}</h2>;
}
