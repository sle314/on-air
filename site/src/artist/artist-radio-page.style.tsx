import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export function RadioShows({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3">{children}</div>;
}

/** A show's part, opened and closed by its summary line. */
export function ShowPart({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group rounded-lg border">
      {children}
    </details>
  );
}

export function ShowPartSummary({ children }: { children: ReactNode }) {
  return (
    <summary className="flex cursor-pointer list-none items-center gap-3 p-3 [&::-webkit-details-marker]:hidden">
      <ChevronRight
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
      />
      <span className="flex min-w-0 flex-col">{children}</span>
    </summary>
  );
}

export function ShowPartName({ children }: { children: string }) {
  return <span className="font-medium">{children}</span>;
}

export function ShowPartFacts({ children }: { children: ReactNode }) {
  return <span className="text-sm text-muted-foreground">{children}</span>;
}

export function ShowPartBody({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2 border-t px-3 pb-3 pt-2">{children}</div>;
}

export function ShowPartLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="text-sm text-muted-foreground hover:underline">
      {children}
    </Link>
  );
}
