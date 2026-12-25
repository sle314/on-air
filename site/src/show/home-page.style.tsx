import Link from "next/link";
import type { ReactNode } from "react";

export function ShowCardGrid({ children }: { children: ReactNode }) {
  return <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">{children}</ul>;
}

export function ShowCard({ children }: { children: ReactNode }) {
  return <li className="relative">{children}</li>;
}

/** Hidden while empty, so the server-drawn page, signed in or not, shows no blank box. */
export function ShowCardStar({ children }: { children: ReactNode }) {
  return (
    <div className="absolute top-1.5 right-1.5 flex max-h-[calc(100%-0.75rem)] max-w-[calc(100%-0.75rem)] flex-col overflow-y-auto items-end gap-1 rounded-md bg-background p-0.5 text-right shadow-sm ring-1 ring-border empty:hidden">
      {children}
    </div>
  );
}

export function ShowCardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="group block space-y-2">
      {children}
    </Link>
  );
}

export function ShowCardName({ children }: { children: string }) {
  return <div className="font-medium leading-tight">{children}</div>;
}

export function ShowCardProgress({ children }: { children: string }) {
  return <div className="text-sm text-muted-foreground">{children}</div>;
}
