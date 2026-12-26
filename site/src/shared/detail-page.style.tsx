import Link from "next/link";
import type { ReactNode } from "react";

export function PageBody({ tabbed = false, children }: { tabbed?: boolean; children: ReactNode }) {
  return <div className={tabbed ? "space-y-8" : "space-y-10"}>{children}</div>;
}

export function PageHeader({ children }: { children: ReactNode }) {
  return <header className="flex flex-col gap-6 sm:flex-row sm:items-start">{children}</header>;
}

// Ends level with the 160px picture beside it, not with a photo credit hanging below it.
export function HeaderDetails({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 sm:justify-end sm:not-only:min-h-40">
      {children}
    </div>
  );
}

/** Hidden while empty, as before a signed-in visitor's star is drawn. */
export function HeaderAction({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 empty:hidden">{children}</div>
  );
}

/** The line above the title sits right on it, as one item of the details. */
export function HeaderTitleBlock({ children }: { children: ReactNode }) {
  return <div>{children}</div>;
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

export function HeaderParentLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="text-sm text-muted-foreground hover:underline">
      {children}
    </Link>
  );
}

export function HeaderFactsRow({ children }: { children: ReactNode }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      {children}
    </p>
  );
}
