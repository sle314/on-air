import type { ReactNode } from "react";

export function TableNote({ children }: { children: string }) {
  return <p className="text-muted-foreground">{children}</p>;
}

export function TableStack({ children }: { children: ReactNode }) {
  return <div className="space-y-4">{children}</div>;
}

export function TableChoicesRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-6 gap-y-2">{children}</div>;
}
