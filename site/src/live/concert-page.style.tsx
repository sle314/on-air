import type { ReactNode } from "react";

export function ConcertNote({ children }: { children: string }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

export function ConcertSets({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-4">{children}</div>;
}

export function SetHeading({ children }: { children: string }) {
  return <h3 className="text-sm font-medium text-muted-foreground">{children}</h3>;
}
