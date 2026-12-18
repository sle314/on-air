import Link from "next/link";
import type { ReactNode } from "react";

export function ShowCardGrid({ children }: { children: ReactNode }) {
  return <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">{children}</ul>;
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
