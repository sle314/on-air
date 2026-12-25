import Link from "next/link";
import type { ReactNode } from "react";

export function EntryGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 md:grid-cols-3">{children}</div>;
}

export function EntryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="block space-y-1 rounded-xl bg-card p-4 ring-1 ring-border transition-colors hover:bg-muted"
    >
      {children}
    </Link>
  );
}

export function EntryTitle({ children }: { children: string }) {
  return <span className="block font-medium">{children}</span>;
}

export function EntryText({ children }: { children: string }) {
  return <span className="block text-sm text-muted-foreground">{children}</span>;
}
