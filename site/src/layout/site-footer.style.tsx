import Link from "next/link";
import type { ReactNode } from "react";

export function SiteFooterBar({ children }: { children: ReactNode }) {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl gap-4 px-4 py-4 text-sm">{children}</div>
    </footer>
  );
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
