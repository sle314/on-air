import Link from "next/link";
import type { ReactNode } from "react";

export function FocusFieldStack({ children }: { children: ReactNode }) {
  return <div className="space-y-2">{children}</div>;
}

export function FocusNotFound({ children }: { children: string }) {
  return (
    <p role="status" className="text-sm text-muted-foreground">
      {children}
    </p>
  );
}

export function FocusSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="space-y-4">
      {children}
    </section>
  );
}

export function FocusTitle({ children }: { children: ReactNode }) {
  return <h2 className="font-heading text-lg font-semibold tracking-tight">{children}</h2>;
}

export function FocusArtistLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="hover:underline">
      {children}
    </Link>
  );
}

export function FocusCards({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{children}</div>;
}
