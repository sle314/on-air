import Link from "next/link";
import type { ReactNode } from "react";

export function PageBody({ children }: { children: ReactNode }) {
  return <div className="space-y-10">{children}</div>;
}

export function PageHeader({ children }: { children: ReactNode }) {
  return <header className="flex flex-col gap-6 sm:flex-row sm:items-end">{children}</header>;
}

export function HeaderDetails({ children }: { children: ReactNode }) {
  return <div className="space-y-2">{children}</div>;
}

export function PageTitle({ children }: { children: string }) {
  return <h1 className="font-heading text-3xl font-semibold tracking-tight">{children}</h1>;
}

export function HeaderFacts({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

export function HighlightsLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
      className="inline-block text-sm text-muted-foreground underline hover:text-foreground"
    >
      {children}
    </Link>
  );
}
