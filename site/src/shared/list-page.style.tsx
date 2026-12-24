import type { ReactNode } from "react";

export function ListPageSection({ children }: { children: ReactNode }) {
  return <section className="space-y-6">{children}</section>;
}

export function ListPageHeading({ children, id }: { children: string; id?: string }) {
  return (
    <h1
      id={id}
      tabIndex={id ? -1 : undefined}
      className="font-heading text-2xl font-semibold tracking-tight rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
    </h1>
  );
}

export function ListPageHeaderBox({ children }: { children: ReactNode }) {
  return <div className="space-y-2">{children}</div>;
}

export function ListPageIntro({ children }: { children: string }) {
  return <p className="max-w-prose text-muted-foreground">{children}</p>;
}

export function ListNoteText({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground">{children}</p>;
}

export function ListColumnsGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-10 md:grid-cols-2">{children}</div>;
}
