import Link from "next/link";
import type { ReactNode } from "react";

export function ShowLayoutStack({ children }: { children: ReactNode }) {
  return <div className="space-y-8">{children}</div>;
}

export function ShowPlayedLists({ children }: { children: ReactNode }) {
  return <div className="space-y-6">{children}</div>;
}

export function SectionAllLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="text-sm hover:underline">
      {children}
    </Link>
  );
}
