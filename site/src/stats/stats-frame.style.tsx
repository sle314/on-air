import type { ReactNode } from "react";

export function StatsPageStack({ children }: { children: ReactNode }) {
  return <div className="space-y-6">{children}</div>;
}

export function StatsBodyBox({ children }: { children: ReactNode }) {
  return <div className="space-y-8">{children}</div>;
}

export function StatsResultsBox({ children }: { children: ReactNode }) {
  return <div className="space-y-6">{children}</div>;
}

export function ResultsHead({ children }: { children: ReactNode }) {
  return <div className="space-y-2">{children}</div>;
}

export function CountedLine({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}
