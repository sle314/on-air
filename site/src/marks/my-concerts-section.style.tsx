import Link from "next/link";
import type { ReactNode } from "react";

export function MyConcertsBox({ children }: { children: ReactNode }) {
  return <div className="space-y-4">{children}</div>;
}

export function MyCards({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{children}</div>;
}

export function EntryLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="hover:underline">
      {children}
    </Link>
  );
}

export function EntryDetail({ children }: { children: string }) {
  return <span className="text-muted-foreground"> · {children}</span>;
}

export function AddConcertsLink({ href, children }: { href: string; children: string }) {
  return (
    <p>
      <Link
        href={href}
        className="text-sm font-medium underline underline-offset-4 hover:text-muted-foreground"
      >
        {children}
      </Link>
    </p>
  );
}
