import Link from "next/link";
import type { ReactNode } from "react";

export function SiteFooterBar({ children }: { children: ReactNode }) {
  return (
    <footer className="mt-12 border-t bg-muted/40">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 text-sm sm:flex-row sm:items-center sm:justify-between">
        {children}
      </div>
    </footer>
  );
}

export function FooterAbout({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground">{children}</p>;
}

export function FooterName({ children }: { children: string }) {
  return <span className="mr-2 font-heading font-semibold text-foreground">{children}</span>;
}

export function FooterLinks({ children }: { children: ReactNode }) {
  return <div className="flex gap-4">{children}</div>;
}

export function FooterLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center text-muted-foreground hover:text-foreground hover:underline sm:min-h-0"
    >
      {children}
    </Link>
  );
}
