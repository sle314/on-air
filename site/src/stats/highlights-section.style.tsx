import type { ReactNode } from "react";

export function HighlightsBox({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="space-y-4">
      {children}
    </section>
  );
}

export function TypicalYear({ children }: { children: string }) {
  return <p className="text-muted-foreground">{children}</p>;
}

export function HighlightCards({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{children}</div>;
}

export function PairedSongs({ children }: { children: ReactNode }) {
  return (
    <span className="block space-y-1 border-l-2 border-muted-foreground/30 pl-2.5">{children}</span>
  );
}

export function OverTime({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{children}</div>;
}
