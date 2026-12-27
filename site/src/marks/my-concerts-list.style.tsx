import Link from "next/link";
import type { ReactNode } from "react";

export function MyConcertsListBox({ children }: { children: ReactNode }) {
  return <div className="space-y-4">{children}</div>;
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
